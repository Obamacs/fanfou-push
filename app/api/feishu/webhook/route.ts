import crypto from "crypto";
import { after, NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import {
  getAuthorizedFeishuOpenIds,
  replyFeishuMessage,
} from "@/lib/alert";
import { answerFeishuOpsQuery } from "@/lib/feishu-ops-bot";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Decrypt Feishu AES-256-CBC encrypted event payload when FEISHU_ENCRYPT_KEY is set.
 * Spec: key = SHA256(encryptKey), ciphertext = base64(IV[16] + encrypted).
 */
function decryptFeishuPayload(encryptedBase64: string, encryptKey: string): string {
  const key = crypto.createHash("sha256").update(encryptKey).digest();
  const raw = Buffer.from(encryptedBase64, "base64");
  const iv = raw.subarray(0, 16);
  const encrypted = raw.subarray(16);
  const decipher = crypto.createDecipheriv("aes-256-cbc", key, iv);
  const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]);
  return decrypted.toString("utf8");
}

interface FeishuEventPayload {
  type?: string;
  challenge?: string;
  token?: string;
  encrypt?: string;
  schema?: string;
  header?: {
    event_id?: string;
    event_type?: string;
    token?: string;
  };
  event?: {
    sender?: {
      sender_id?: {
        open_id?: string;
        user_id?: string;
      };
      sender_type?: string;
    };
    message?: {
      message_id?: string;
      chat_id?: string;
      chat_type?: string;
      message_type?: string;
      content?: string;
    };
  };
}

/**
 * GET /api/feishu/webhook
 * Simple readiness probe for checking webhook deployment.
 */
export async function GET() {
  return NextResponse.json({
    ok: true,
    service: "fanfou-feishu-ops-bot",
    configured: Boolean(
      process.env.FEISHU_APP_ID && process.env.FEISHU_APP_SECRET
    ),
  });
}

/**
 * POST /api/feishu/webhook
 * Feishu Event Subscription callback endpoint:
 * 1. Handles `url_verification` challenge handshake.
 * 2. Handles `im.message.receive_v1` events via Next.js `after()` to reply within Feishu's 3s ACK SLA.
 */
export async function POST(req: NextRequest) {
  try {
    let payload = (await req.json().catch(() => null)) as FeishuEventPayload | null;
    if (!payload || typeof payload !== "object") {
      return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
    }

    // Decrypt if Feishu Encrypt Key is enabled
    if (typeof payload.encrypt === "string") {
      const encryptKey = process.env.FEISHU_ENCRYPT_KEY?.trim();
      if (!encryptKey) {
        console.error("[FEISHU-WEBHOOK] Received encrypted event but FEISHU_ENCRYPT_KEY is not set");
        return NextResponse.json(
          { error: "FEISHU_ENCRYPT_KEY not configured" },
          { status: 500 }
        );
      }
      try {
        const decryptedText = decryptFeishuPayload(payload.encrypt, encryptKey);
        payload = JSON.parse(decryptedText) as FeishuEventPayload;
      } catch (err) {
        console.error("[FEISHU-WEBHOOK] Decryption failed:", err);
        return NextResponse.json({ error: "Decryption failed" }, { status: 400 });
      }
    }

    // Verify Verification Token if configured
    const expectedToken = process.env.FEISHU_VERIFICATION_TOKEN?.trim();
    const incomingToken = payload.header?.token || payload.token || "";
    if (expectedToken && (!incomingToken || !safeEqual(incomingToken, expectedToken))) {
      console.warn("[FEISHU-WEBHOOK] Verification token mismatch");
      return NextResponse.json({ error: "Invalid verification token" }, { status: 401 });
    }

    // 1. Feishu URL Verification handshake
    if (payload.type === "url_verification" && typeof payload.challenge === "string") {
      return NextResponse.json({ challenge: payload.challenge });
    }

    // 2. Ignore non-message events
    const eventType = payload.header?.event_type;
    if (eventType !== "im.message.receive_v1") {
      return NextResponse.json({ ok: true, ignored: eventType || "unknown" });
    }

    const eventId = payload.header?.event_id;
    const senderType = payload.event?.sender?.sender_type;
    const senderOpenId = payload.event?.sender?.sender_id?.open_id;
    const messageId = payload.event?.message?.message_id;
    const chatId = payload.event?.message?.chat_id;
    const messageType = payload.event?.message?.message_type;
    const rawContent = payload.event?.message?.content;

    // Ignore bot/system messages to prevent echo loops
    if (senderType !== "user" || !messageId || !rawContent) {
      return NextResponse.json({ ok: true, ignored: "non-user-or-empty" });
    }

    // Only handle text messages
    if (messageType !== "text") {
      after(async () => {
        await replyFeishuMessage(
          messageId,
          "目前仅支持文字提问哦，发送「帮助」查看可查询的运营指令。",
          chatId
        );
      });
      return NextResponse.json({ ok: true });
    }

    let userText = "";
    try {
      const parsedContent = JSON.parse(rawContent) as { text?: string };
      userText = (parsedContent.text || "").trim();
    } catch {
      userText = rawContent.trim();
    }

    if (!userText) {
      return NextResponse.json({ ok: true, ignored: "blank-text" });
    }

    // Deduplicate Feishu webhook retries using WebhookEvent table
    if (eventId) {
      try {
        await db.webhookEvent.create({
          data: {
            provider: "feishu",
            eventId,
            eventType,
            status: "PROCESSING",
            payload: {
              senderOpenId: senderOpenId ?? null,
              chatId: chatId ?? null,
              messageId,
              text: userText.slice(0, 200),
            },
          },
        });
      } catch (err: unknown) {
        const prismaErr = err as { code?: string };
        if (prismaErr?.code === "P2002") {
          return NextResponse.json({ ok: true, duplicate: true });
        }
        console.error("[FEISHU-WEBHOOK] Dedup write warning:", err);
      }
    }

    // Process query and reply asynchronously after fast 200 ACK
    after(async () => {
      try {
        const allowedOpenIds = await getAuthorizedFeishuOpenIds();
        if (allowedOpenIds.size > 0 && (!senderOpenId || !allowedOpenIds.has(senderOpenId))) {
          console.warn(
            `[FEISHU-WEBHOOK] Unauthorized sender open_id=${senderOpenId ?? "unknown"}`
          );
          await replyFeishuMessage(
            messageId,
            "抱歉，仅授权管理员可查询饭否内部运营数据。如需开通权限，请管理员将你的 open_id 加入 FEISHU_ALLOWED_OPEN_IDS。",
            chatId
          );
          if (eventId) {
            await db.webhookEvent.updateMany({
              where: { provider: "feishu", eventId },
              data: { status: "COMPLETED", processedAt: new Date() },
            });
          }
          return;
        }

        const answer = await answerFeishuOpsQuery(userText, senderOpenId);
        await replyFeishuMessage(messageId, answer, chatId);

        if (eventId) {
          await db.webhookEvent.updateMany({
            where: { provider: "feishu", eventId },
            data: { status: "COMPLETED", processedAt: new Date() },
          });
        }
      } catch (err) {
        console.error("[FEISHU-WEBHOOK] Async reply error:", err);
        if (eventId) {
          await db.webhookEvent.updateMany({
            where: { provider: "feishu", eventId },
            data: {
              status: "FAILED",
              error: err instanceof Error ? err.message : "Unknown error",
              processedAt: new Date(),
            },
          });
        }
      }
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("[FEISHU-WEBHOOK] Error:", error);
    return NextResponse.json({ error: "Webhook processing error" }, { status: 500 });
  }
}
