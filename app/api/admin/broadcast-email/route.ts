import { NextRequest, NextResponse } from "next/server";
import { Resend } from "resend";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/api-helpers";
import { assertCronAuthorized } from "@/lib/cron-auth";
import { EMAIL_FROM } from "@/lib/email";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const EXCLUDED_DOMAINS = new Set([
  "test.com",
  "fanfou.com",
  "example.com",
  "q.com",
]);
const EXCLUDED_EMAILS = new Set(["admin@meal-meet.com"]);

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function buildBroadcastHtml(
  paragraphs: string[],
  ctaText: string,
  ctaUrl: string
): string {
  const safeCtaText = escapeHtml(ctaText);
  const safeCtaUrl = escapeHtml(ctaUrl);
  const paragraphsHtml = paragraphs
    .map(
      (p) =>
        `<p style="margin: 0 0 14px 0; font-size: 15px; line-height: 1.8;">${escapeHtml(p)}</p>`
    )
    .join("\n    ");

  return `
<div style="font-family: -apple-system, BlinkMacSystemFont, 'PingFang SC', 'Helvetica Neue', sans-serif; max-width: 520px; margin: 0 auto; color: #2D2420; padding: 24px 16px;">
  <h1 style="color: #FF2442; font-size: 26px; margin: 0 0 20px 0;">饭否 🍚</h1>
  <div style="background-color: #FFF9F7; border: 1px solid #F0DFDA; border-radius: 14px; padding: 24px;">
    ${paragraphsHtml}
    <div style="margin-top: 22px;">
      <a href="${safeCtaUrl}"
         style="display: inline-block; padding: 13px 28px;
                background-color: #FF2442; color: #ffffff;
                text-decoration: none; border-radius: 8px;
                font-weight: 600; font-size: 15px;">
        ${safeCtaText}
      </a>
    </div>
  </div>
  <p style="color: #9D8580; font-size: 12px; margin-top: 20px;">
    饭否 · 每周四晚，6 人一桌的城市盲盒晚餐 · <a href="https://meal-meet.com" style="color: #9D8580;">meal-meet.com</a>
  </p>
</div>
`;
}

export async function POST(req: NextRequest) {
  // Allow either logged-in ADMIN or Bearer CRON_SECRET
  const cronUnauthorized = assertCronAuthorized(req);
  if (cronUnauthorized) {
    const adminAuth = await requireAdmin();
    if (adminAuth.error) {
      return adminAuth.error;
    }
  }

  try {
    const body = await req.json();
    const subject = typeof body.subject === "string" ? body.subject.trim() : "";
    const rawParagraphs: string[] = Array.isArray(body.paragraphs)
      ? body.paragraphs
          .filter((p: unknown): p is string => typeof p === "string")
          .map((p: string) => p.trim())
          .filter(Boolean)
      : typeof body.content === "string"
        ? body.content
            .split(/\n+/)
            .map((p: string) => p.trim())
            .filter(Boolean)
        : [];

    const ctaText =
      typeof body.ctaText === "string" && body.ctaText.trim()
        ? body.ctaText.trim()
        : "前往饭否查看活动并报名";
    const ctaUrl =
      typeof body.ctaUrl === "string" && body.ctaUrl.startsWith("https://")
        ? body.ctaUrl.trim()
        : "https://meal-meet.com/events";
    const dryRun = Boolean(body.dryRun);

    if (!subject || rawParagraphs.length === 0) {
      return NextResponse.json(
        { error: "请提供邮件主题 (subject) 和正文内容 (paragraphs/content)" },
        { status: 400 }
      );
    }

    const users = await db.user.findMany({
      where: { isActive: true, isBanned: false, email: { not: null } },
      select: { email: true },
    });

    const seen = new Set<string>();
    const recipients: string[] = [];
    let skippedCount = 0;

    for (const u of users) {
      if (!u.email) continue;
      const email = u.email.trim().toLowerCase();
      if (seen.has(email)) {
        skippedCount++;
        continue;
      }
      seen.add(email);
      const domain = email.split("@")[1] || "";
      if (EXCLUDED_EMAILS.has(email) || EXCLUDED_DOMAINS.has(domain)) {
        skippedCount++;
        continue;
      }
      recipients.push(email);
    }

    if (dryRun) {
      return NextResponse.json({
        dryRun: true,
        recipientCount: recipients.length,
        skippedCount,
        recipients,
      });
    }

    const apiKey = process.env.RESEND_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        { error: "系统未配置 RESEND_API_KEY" },
        { status: 500 }
      );
    }

    const resend = new Resend(apiKey);
    const html = buildBroadcastHtml(rawParagraphs, ctaText, ctaUrl);
    const text = `${rawParagraphs.join("\n\n")}\n\n${ctaText}：${ctaUrl}`;

    let sentCount = 0;
    const errors: Array<{ batchIndex: number; message: string }> = [];

    // Resend batch API supports up to 100 emails per request
    const BATCH_SIZE = 100;
    for (let i = 0; i < recipients.length; i += BATCH_SIZE) {
      const chunk = recipients.slice(i, i + BATCH_SIZE);
      const payload = chunk.map((to) => ({
        from: EMAIL_FROM,
        to,
        subject,
        html,
        text,
      }));

      const res = await resend.batch.send(payload, {
        batchValidation: "permissive",
      });

      if (res.error) {
        errors.push({ batchIndex: i / BATCH_SIZE, message: res.error.message });
      } else {
        sentCount += res.data?.data?.length ?? chunk.length;
        if (res.data?.errors && res.data.errors.length > 0) {
          for (const itemErr of res.data.errors) {
            errors.push({
              batchIndex: i + itemErr.index,
              message: itemErr.message,
            });
          }
        }
      }
    }

    return NextResponse.json({
      success: errors.length === 0,
      totalRecipients: recipients.length,
      sentCount,
      skippedCount,
      errors,
    });
  } catch (error) {
    console.error("[Broadcast Email] Error:", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : "群发邮件失败，请稍后重试",
      },
      { status: 500 }
    );
  }
}
