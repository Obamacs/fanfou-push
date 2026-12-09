import crypto from "crypto";
import { Resend } from "resend";
import { revalidatePath, revalidateTag } from "next/cache";
import type { EventStatus, Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { logAdminAction } from "@/lib/admin-audit";
import { issueCoupon } from "@/lib/coupon";
import { EMAIL_FROM } from "@/lib/email";
import { createEventSchema } from "@/lib/validation";

const PENDING_PREFIX = "feishu_pending:";
const PENDING_TTL_MS = 10 * 60 * 1000; // 10 minutes
const CST_OFFSET_MS = 8 * 60 * 60 * 1000;

const EXCLUDED_DOMAINS = new Set([
  "test.com",
  "fanfou.com",
  "example.com",
  "q.com",
]);
const EXCLUDED_EMAILS = new Set(["admin@meal-meet.com"]);

export type FeishuOpsActionType =
  | "CREATE_EVENT"
  | "UPDATE_EVENT_STATUS"
  | "CONFIRM_ORDER"
  | "CANCEL_ORDER"
  | "REFUND_ORDER"
  | "BROADCAST_EMAIL";

export interface PendingFeishuAction {
  code: string;
  senderOpenId: string;
  action: FeishuOpsActionType;
  payload: Record<string, unknown>;
  previewText: string;
  createdAt: string;
  expiresAt: string;
}

function formatCst(date: Date): string {
  const cst = new Date(date.getTime() + CST_OFFSET_MS);
  const yyyy = cst.getUTCFullYear();
  const mm = String(cst.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(cst.getUTCDate()).padStart(2, "0");
  const hh = String(cst.getUTCHours()).padStart(2, "0");
  const mi = String(cst.getUTCMinutes()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd} ${hh}:${mi}`;
}

function generateConfirmCode(): string {
  // Unambiguous uppercase alphanumeric 4-char code
  const alphabet = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
  const bytes = crypto.randomBytes(4);
  let code = "";
  for (let i = 0; i < 4; i++) {
    code += alphabet[bytes[i] % alphabet.length];
  }
  return code;
}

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

async function resolveAdminUserId(): Promise<string> {
  const configuredEmail = process.env.OPS_ADMIN_EMAIL?.trim().toLowerCase();
  if (configuredEmail) {
    const specific = await db.user.findFirst({
      where: {
        email: configuredEmail,
        role: "ADMIN",
        isActive: true,
        isBanned: false,
      },
      select: { id: true },
    });
    if (specific) return specific.id;
  }

  const fallback = await db.user.findFirst({
    where: { role: "ADMIN", isActive: true, isBanned: false },
    orderBy: { createdAt: "asc" },
    select: { id: true },
  });
  if (!fallback) {
    throw new Error("未找到可用的管理员账号");
  }
  return fallback.id;
}

async function cleanupExpiredPendingActions(): Promise<void> {
  try {
    const cutoff = new Date(Date.now() - PENDING_TTL_MS * 2);
    await db.appSettings.deleteMany({
      where: {
        key: { startsWith: PENDING_PREFIX },
        updatedAt: { lt: cutoff },
      },
    });
  } catch {
    // Non-fatal cleanup error
  }
}

export async function savePendingFeishuAction(input: {
  senderOpenId: string;
  action: FeishuOpsActionType;
  payload: Record<string, unknown>;
  previewText: string;
}): Promise<PendingFeishuAction> {
  void cleanupExpiredPendingActions();

  const code = generateConfirmCode();
  const now = new Date();
  const record: PendingFeishuAction = {
    code,
    senderOpenId: input.senderOpenId,
    action: input.action,
    payload: input.payload,
    previewText: input.previewText,
    createdAt: now.toISOString(),
    expiresAt: new Date(now.getTime() + PENDING_TTL_MS).toISOString(),
  };

  await db.appSettings.upsert({
    where: { key: `${PENDING_PREFIX}${code}` },
    create: {
      key: `${PENDING_PREFIX}${code}`,
      value: JSON.stringify(record),
    },
    update: {
      value: JSON.stringify(record),
    },
  });

  return record;
}

export async function cancelPendingFeishuAction(
  codeRaw: string,
  senderOpenId: string
): Promise<string> {
  const code = codeRaw.replace(/^#/, "").trim().toUpperCase();
  const key = `${PENDING_PREFIX}${code}`;
  const row = await db.appSettings.findUnique({ where: { key } });
  if (!row) {
    return `未找到确认码 ${code} 对应的待执行草稿（可能已取消或已过期）。`;
  }

  try {
    const record = JSON.parse(row.value) as PendingFeishuAction;
    if (record.senderOpenId !== senderOpenId) {
      return "仅原发起人可取消该待确认操作。";
    }
  } catch {
    // Ignore parse error and delete anyway
  }

  await db.appSettings.delete({ where: { key } }).catch(() => {});
  return `✅ 已取消待确认操作 #${code}，未对线上数据做任何修改。`;
}

export async function listPendingFeishuActions(
  senderOpenId: string
): Promise<string> {
  const rows = await db.appSettings.findMany({
    where: { key: { startsWith: PENDING_PREFIX } },
    orderBy: { updatedAt: "desc" },
    take: 10,
  });

  const nowMs = Date.now();
  const active: PendingFeishuAction[] = [];
  for (const r of rows) {
    try {
      const parsed = JSON.parse(r.value) as PendingFeishuAction;
      if (
        parsed.senderOpenId === senderOpenId &&
        Date.parse(parsed.expiresAt) > nowMs
      ) {
        active.push(parsed);
      }
    } catch {
      // ignore malformed
    }
  }

  if (active.length === 0) {
    return "当前没有待确认的操作草稿。";
  }

  return [
    `📝 当前有 ${active.length} 条待确认操作草稿：`,
    "",
    ...active.map(
      (a) =>
        `• 确认码 #${a.code}（${a.action}）\n${a.previewText}\n  回复「确认 ${a.code}」执行，或「取消 ${a.code}」放弃`
    ),
  ].join("\n\n");
}

async function resolveBroadcastRecipients(filter: {
  city?: string;
  onlyOnboarded?: boolean;
  onlyNotOnboarded?: boolean;
  onlyNoPhone?: boolean;
  excludeEventId?: string;
}): Promise<{ recipients: string[]; skippedCount: number }> {
  const where: Prisma.UserWhereInput = {
    isActive: true,
    isBanned: false,
    email: { not: null },
  };

  if (typeof filter.city === "string" && filter.city.trim()) {
    where.city = { contains: filter.city.trim(), mode: "insensitive" };
  }
  if (filter.onlyOnboarded) {
    where.isOnboarded = true;
  } else if (filter.onlyNotOnboarded) {
    where.isOnboarded = false;
  }
  if (filter.onlyNoPhone) {
    where.phone = null;
  }
  if (typeof filter.excludeEventId === "string" && filter.excludeEventId.trim()) {
    where.eventAttendances = {
      none: {
        eventId: filter.excludeEventId.trim(),
        status: { in: ["PENDING", "CONFIRMED", "WAITLISTED"] },
      },
    };
  }

  const users = await db.user.findMany({
    where,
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

  return { recipients, skippedCount };
}

/**
 * Validates & builds a safe dry-run preview + persists a pending action awaiting confirmation.
 */
export async function prepareFeishuActionDraft(
  senderOpenId: string,
  action: FeishuOpsActionType,
  rawPayload: Record<string, unknown>
): Promise<string> {
  switch (action) {
    case "CREATE_EVENT": {
      const normalized = {
        title: typeof rawPayload.title === "string" ? rawPayload.title.trim() : "",
        description:
          typeof rawPayload.description === "string"
            ? rawPayload.description.trim()
            : null,
        type:
          typeof rawPayload.type === "string" && rawPayload.type.trim()
            ? rawPayload.type.trim()
            : "聚餐晚宴",
        city:
          typeof rawPayload.city === "string" && rawPayload.city.trim()
            ? rawPayload.city.trim()
            : "长沙",
        address:
          typeof rawPayload.address === "string" && rawPayload.address.trim()
            ? rawPayload.address.trim()
            : null,
        date: typeof rawPayload.date === "string" ? rawPayload.date.trim() : "",
        maxAttendees:
          rawPayload.maxAttendees !== undefined
            ? Number(rawPayload.maxAttendees)
            : 6,
        priceAmount:
          rawPayload.priceAmount !== undefined
            ? Number(rawPayload.priceAmount)
            : 15,
        imageUrl:
          typeof rawPayload.imageUrl === "string" && rawPayload.imageUrl.trim()
            ? rawPayload.imageUrl.trim()
            : "/dinner-event.jpg",
        estimatedSpend:
          typeof rawPayload.estimatedSpend === "string" &&
          rawPayload.estimatedSpend.trim()
            ? rawPayload.estimatedSpend.trim()
            : "经济实惠 (￥50-100/人)",
        estimatedCuisine:
          typeof rawPayload.estimatedCuisine === "string" &&
          rawPayload.estimatedCuisine.trim()
            ? rawPayload.estimatedCuisine.trim()
            : "香辣湘菜/川菜",
        estimatedSpicy:
          typeof rawPayload.estimatedSpicy === "string" &&
          rawPayload.estimatedSpicy.trim()
            ? rawPayload.estimatedSpicy.trim()
            : "微辣",
        alcoholPolicy:
          typeof rawPayload.alcoholPolicy === "string" &&
          rawPayload.alcoholPolicy.trim()
            ? rawPayload.alcoholPolicy.trim()
            : "自由饮酒",
      };

      const parsed = createEventSchema.safeParse(normalized);
      if (!parsed.success) {
        const issues = parsed.error.issues.map((i) => i.message).join("；");
        return `⚠️ 活动参数不完整或无效：${issues}\n\n请补充后再发给我（例如明确日期时间、城市、人数、费用与地点）。`;
      }

      const d = parsed.data;
      const previewText = [
        `标题：${d.title}`,
        `城市 / 类型：${d.city} · ${d.type}`,
        `时间：${formatCst(new Date(d.date))}`,
        `地点（24h前自动保密）：${d.address || "待定"}`,
        `人数上限：${d.maxAttendees ?? 6} 人 | 押金/报名费：¥${d.priceAmount ?? 0}`,
        `人均档位：${d.estimatedSpend || "-"} | 菜系：${d.estimatedCuisine || "-"} | 辣度：${d.estimatedSpicy || "-"}`,
        d.description ? `简介：${d.description}` : "",
      ]
        .filter(Boolean)
        .join("\n");

      const draft = await savePendingFeishuAction({
        senderOpenId,
        action: "CREATE_EVENT",
        payload: d as unknown as Record<string, unknown>,
        previewText,
      });

      return [
        "📝 【发布活动预览】（尚未上线）",
        previewText,
        "",
        `👉 确认发布请回复：确认 ${draft.code}`,
        `👉 放弃请回复：取消 ${draft.code}（10 分钟内有效）`,
      ].join("\n");
    }

    case "UPDATE_EVENT_STATUS": {
      const eventId =
        typeof rawPayload.eventId === "string" ? rawPayload.eventId.trim() : "";
      const titleQuery =
        typeof rawPayload.title === "string" ? rawPayload.title.trim() : "";
      const status =
        typeof rawPayload.status === "string"
          ? rawPayload.status.trim().toUpperCase()
          : "";

      if (!["UPCOMING", "ONGOING", "COMPLETED", "CANCELLED"].includes(status)) {
        return "⚠️ 无效的活动状态，仅支持 UPCOMING / ONGOING / COMPLETED / CANCELLED。";
      }

      const event = eventId
        ? await db.event.findUnique({ where: { id: eventId } })
        : titleQuery
          ? await db.event.findFirst({
              where: { title: { contains: titleQuery, mode: "insensitive" } },
              orderBy: { createdAt: "desc" },
            })
          : null;

      if (!event) {
        return "⚠️ 未找到匹配的活动，请提供更准确的活动标题或 ID。";
      }

      const previewText = `活动：【${event.city}】${event.title}\n当前状态：${event.status} → 修改为：${status}`;
      const draft = await savePendingFeishuAction({
        senderOpenId,
        action: "UPDATE_EVENT_STATUS",
        payload: { eventId: event.id, status },
        previewText,
      });

      return [
        "📝 【修改活动状态预览】（尚未执行）",
        previewText,
        "",
        `👉 确认执行请回复：确认 ${draft.code}`,
        `👉 放弃请回复：取消 ${draft.code}（10 分钟内有效）`,
      ].join("\n");
    }

    case "CONFIRM_ORDER":
    case "CANCEL_ORDER": {
      const orderCode =
        typeof rawPayload.orderCode === "string"
          ? rawPayload.orderCode.trim().toUpperCase()
          : "";
      if (!orderCode) {
        return "⚠️ 请提供要处理的订单号（例如 MM489297）。";
      }

      const order = await db.reservationOrder.findUnique({
        where: { orderCode },
        include: {
          user: {
            select: { name: true, phone: true, email: true, refundRealName: true },
          },
          event: { select: { title: true, date: true } },
        },
      });

      if (!order) {
        return `⚠️ 未找到订单号 ${orderCode}，请核对后重试。`;
      }
      if (order.status !== "PENDING") {
        return `⚠️ 订单 ${orderCode} 当前状态为 ${order.status}，无法重复处理。`;
      }

      const isConfirm = action === "CONFIRM_ORDER";
      const previewText = [
        `操作：${isConfirm ? "确认收款并锁定席位" : "取消待支付订单"}`,
        `订单号：${order.orderCode}`,
        `用户：${order.user.name}${order.user.refundRealName ? `（${order.user.refundRealName}）` : ""} | ${order.user.phone || order.user.email || "-"}`,
        `活动：${order.event.title} (${formatCst(order.event.date)})`,
        `金额：¥${order.amount}（组织费 ¥${order.platformFee} + 押金 ¥${order.depositFee}）`,
      ].join("\n");

      const draft = await savePendingFeishuAction({
        senderOpenId,
        action,
        payload: { orderId: order.id, orderCode: order.orderCode },
        previewText,
      });

      return [
        `📝 【${isConfirm ? "确认收款" : "取消订单"}预览】（尚未执行）`,
        previewText,
        "",
        `👉 确认执行请回复：确认 ${draft.code}`,
        `👉 放弃请回复：取消 ${draft.code}（10 分钟内有效）`,
      ].join("\n");
    }

    case "REFUND_ORDER": {
      const orderCode =
        typeof rawPayload.orderCode === "string"
          ? rawPayload.orderCode.trim().toUpperCase()
          : "";
      const mode =
        rawPayload.mode === "forfeit" ? "forfeit" : "refund";

      if (!orderCode) {
        return "⚠️ 请提供要标记退款的订单号（例如 MM489297）。";
      }

      const order = await db.reservationOrder.findUnique({
        where: { orderCode },
        include: {
          user: {
            select: {
              name: true,
              phone: true,
              refundMethod: true,
              refundAccount: true,
              refundRealName: true,
            },
          },
          event: { select: { title: true } },
        },
      });

      if (!order) {
        return `⚠️ 未找到订单号 ${orderCode}。`;
      }
      if (order.status !== "CONFIRMED") {
        return `⚠️ 订单 ${orderCode} 当前状态为 ${order.status}，只有已确认支付的订单才可处理押金。`;
      }
      if (order.refundStatus === "REFUNDED" || order.refundStatus === "FORFEITED") {
        return `⚠️ 订单 ${orderCode} 的押金已处理完毕（${order.refundStatus}）。`;
      }

      const previewText = [
        `操作：${mode === "refund" ? "标记押金已退还 (REFUNDED)" : "标记爽约没收押金 (FORFEITED)"}`,
        `订单号：${order.orderCode}`,
        `用户：${order.user.name}（实名：${order.user.refundRealName || "-"}，手机：${order.user.phone || "-"}）`,
        `退款账户：${order.user.refundMethod || "-"} / ${order.user.refundAccount || "-"}`,
        `押金金额：¥${order.depositFee} | 活动：${order.event.title}`,
      ].join("\n");

      const draft = await savePendingFeishuAction({
        senderOpenId,
        action: "REFUND_ORDER",
        payload: { orderId: order.id, orderCode: order.orderCode, mode },
        previewText,
      });

      return [
        "📝 【押金处理预览】（尚未执行）",
        previewText,
        "",
        `👉 确认执行请回复：确认 ${draft.code}`,
        `👉 放弃请回复：取消 ${draft.code}（10 分钟内有效）`,
      ].join("\n");
    }

    case "BROADCAST_EMAIL": {
      const subject =
        typeof rawPayload.subject === "string" ? rawPayload.subject.trim() : "";
      const paragraphs = Array.isArray(rawPayload.paragraphs)
        ? rawPayload.paragraphs
            .filter((p): p is string => typeof p === "string")
            .map((p) => p.trim())
            .filter(Boolean)
        : [];
      const ctaText =
        typeof rawPayload.ctaText === "string" && rawPayload.ctaText.trim()
          ? rawPayload.ctaText.trim()
          : "前往饭否查看活动并报名";
      const ctaUrl =
        typeof rawPayload.ctaUrl === "string" &&
        rawPayload.ctaUrl.startsWith("https://")
          ? rawPayload.ctaUrl.trim()
          : "https://meal-meet.com/events";
      const filter =
        rawPayload.filter && typeof rawPayload.filter === "object"
          ? (rawPayload.filter as {
              city?: string;
              onlyOnboarded?: boolean;
              onlyNotOnboarded?: boolean;
              onlyNoPhone?: boolean;
              excludeEventId?: string;
            })
          : {};

      if (!subject || paragraphs.length === 0) {
        return "⚠️ 群发邮件需要明确主题和正文内容，请补充后再试。";
      }

      const { recipients, skippedCount } =
        await resolveBroadcastRecipients(filter);
      if (recipients.length === 0) {
        return "⚠️ 按当前筛选条件匹配到的有效收件人数为 0，已取消生成草稿。";
      }

      const filterDesc =
        [
          filter.city ? `城市=${filter.city}` : null,
          filter.onlyOnboarded ? "仅已完成引导" : null,
          filter.onlyNotOnboarded ? "仅未完成引导" : null,
          filter.onlyNoPhone ? "仅未绑手机" : null,
          filter.excludeEventId ? `排除已报名活动(${filter.excludeEventId})` : null,
        ]
          .filter(Boolean)
          .join("，") || "全量有效注册用户";

      const previewText = [
        `收件范围：${filterDesc}（共 ${recipients.length} 人，自动跳过 ${skippedCount} 个测试/管理员账号）`,
        `邮件主题：${subject}`,
        `正文预览：\n${paragraphs.join("\n")}`,
        `跳转按钮：${ctaText} → ${ctaUrl}`,
      ].join("\n");

      const draft = await savePendingFeishuAction({
        senderOpenId,
        action: "BROADCAST_EMAIL",
        payload: { subject, paragraphs, ctaText, ctaUrl, filter },
        previewText,
      });

      return [
        "📧 【群发邮件预览】（尚未发送）",
        previewText,
        "",
        `👉 确认正式群发请回复：确认 ${draft.code}`,
        `👉 放弃请回复：取消 ${draft.code}（10 分钟内有效）`,
      ].join("\n");
    }
  }
}

/**
 * Executes a previously previewed action after explicit user confirmation (`确认 <CODE>`).
 */
export async function executePendingFeishuAction(
  codeRaw: string,
  senderOpenId: string
): Promise<string> {
  const code = codeRaw.replace(/^#/, "").trim().toUpperCase();
  const key = `${PENDING_PREFIX}${code}`;

  const row = await db.appSettings.findUnique({ where: { key } });
  if (!row) {
    return `⚠️ 未找到确认码 #${code}（可能已执行、已取消或已超过 10 分钟有效期）。`;
  }

  let record: PendingFeishuAction;
  try {
    record = JSON.parse(row.value) as PendingFeishuAction;
  } catch {
    await db.appSettings.delete({ where: { key } }).catch(() => {});
    return `⚠️ 草稿 #${code} 数据损坏，请重新发起指令。`;
  }

  if (record.senderOpenId !== senderOpenId) {
    return "⚠️ 仅原发起管理员可确认执行该操作。";
  }

  if (Date.parse(record.expiresAt) <= Date.now()) {
    await db.appSettings.delete({ where: { key } }).catch(() => {});
    return `⚠️ 确认码 #${code} 已超过 10 分钟有效期，请重新发起指令以获取最新预览。`;
  }

  // Atomically delete pending record first to prevent double execution
  const deleted = await db.appSettings.deleteMany({ where: { key } });
  if (deleted.count !== 1) {
    return `⚠️ 确认码 #${code} 已被处理，请勿重复执行。`;
  }

  const adminUserId = await resolveAdminUserId();

  switch (record.action) {
    case "CREATE_EVENT": {
      const p = record.payload;
      const event = await db.event.create({
        data: {
          title: String(p.title),
          description: typeof p.description === "string" ? p.description : null,
          type: String(p.type || "聚餐晚宴"),
          city: String(p.city || "长沙"),
          address: typeof p.address === "string" ? p.address : null,
          date: new Date(String(p.date)),
          maxAttendees: Number(p.maxAttendees ?? 6),
          priceAmount: Number(p.priceAmount ?? 0),
          imageUrl:
            typeof p.imageUrl === "string" ? p.imageUrl : "/dinner-event.jpg",
          estimatedSpend:
            typeof p.estimatedSpend === "string" ? p.estimatedSpend : null,
          estimatedCuisine:
            typeof p.estimatedCuisine === "string" ? p.estimatedCuisine : null,
          estimatedSpicy:
            typeof p.estimatedSpicy === "string" ? p.estimatedSpicy : null,
          alcoholPolicy:
            typeof p.alcoholPolicy === "string" ? p.alcoholPolicy : null,
          creatorId: adminUserId,
          status: "UPCOMING",
        },
      });

      await logAdminAction({
        adminId: adminUserId,
        action: "EVENT_CREATE",
        targetType: "Event",
        targetId: event.id,
        payload: {
          title: event.title,
          city: event.city,
          date: event.date.toISOString(),
          maxAttendees: event.maxAttendees,
          priceAmount: event.priceAmount,
          actor: "feishu-bot",
          senderOpenId,
        },
      });

      revalidatePath("/");
      revalidatePath("/events");
      revalidatePath("/dashboard");
      revalidateTag("site-knowledge", { expire: 0 });

      return [
        `✅ 活动已正式发布上线！（#${code}）`,
        `标题：${event.title}`,
        `时间：${formatCst(event.date)} | 城市：${event.city} | 限 ${event.maxAttendees} 人`,
        `活动链接：https://meal-meet.com/events/${event.id}`,
      ].join("\n");
    }

    case "UPDATE_EVENT_STATUS": {
      const eventId = String(record.payload.eventId);
      const status = String(record.payload.status) as EventStatus;
      const event = await db.event.update({
        where: { id: eventId },
        data: { status },
      });

      await logAdminAction({
        adminId: adminUserId,
        action: "EVENT_UPDATE",
        targetType: "Event",
        targetId: event.id,
        payload: {
          updatedFields: ["status"],
          status: event.status,
          actor: "feishu-bot",
          senderOpenId,
        },
      });

      revalidatePath("/");
      revalidatePath("/events");
      revalidatePath(`/events/${eventId}`);
      revalidateTag("site-knowledge", { expire: 0 });

      return `✅ 已更新活动状态（#${code}）：\n【${event.city}】${event.title} → ${event.status}`;
    }

    case "CONFIRM_ORDER": {
      const orderId = String(record.payload.orderId);
      const order = await db.reservationOrder.findUnique({
        where: { id: orderId },
        include: {
          user: { select: { name: true, phone: true } },
          event: { select: { title: true } },
        },
      });
      if (!order) return `⚠️ 订单不存在（#${code}）。`;
      if (order.status !== "PENDING") {
        return `⚠️ 订单 ${order.orderCode} 已变为 ${order.status}，未重复确认。`;
      }

      let couponToUse = null;
      let inviteToUse = null;
      if (order.couponCode) {
        couponToUse = await db.freeCoupon.findUnique({
          where: { code: order.couponCode },
        });
        if (!couponToUse) {
          inviteToUse = await db.inviteCode.findUnique({
            where: { code: order.couponCode.toUpperCase() },
            include: { owner: { select: { id: true, name: true } } },
          });
        }
      }

      let shouldIssueReferralCoupon = false;

      await db.$transaction(async (tx) => {
        const updated = await tx.reservationOrder.updateMany({
          where: { id: orderId, status: "PENDING" },
          data: { status: "CONFIRMED" },
        });
        if (updated.count !== 1) {
          throw new Error("订单已被其他管理员处理");
        }

        await tx.eventAttendance.upsert({
          where: {
            eventId_userId: { eventId: order.eventId, userId: order.userId },
          },
          create: {
            eventId: order.eventId,
            userId: order.userId,
            status: "CONFIRMED",
            paidAt: new Date(),
            paymentId: order.orderCode,
          },
          update: {
            status: "CONFIRMED",
            paidAt: new Date(),
            paymentId: order.orderCode,
          },
        });

        if (couponToUse) {
          await tx.freeCoupon.update({
            where: { id: couponToUse.id },
            data: {
              isUsed: true,
              usedAt: new Date(),
              usedForEventId: order.eventId,
            },
          });
        }

        if (inviteToUse) {
          const existingUsage = await tx.inviteCodeUsage.findUnique({
            where: { newUserId: order.userId },
          });
          if (!existingUsage) {
            await tx.inviteCodeUsage.create({
              data: {
                inviteCodeId: inviteToUse.id,
                newUserId: order.userId,
                invitedUserFirstEventAt: new Date(),
              },
            });
            await tx.inviteCode.update({
              where: { id: inviteToUse.id },
              data: { usageCount: { increment: 1 } },
            });
            shouldIssueReferralCoupon = true;
          }
        }
      });

      if (shouldIssueReferralCoupon && inviteToUse) {
        await issueCoupon(
          inviteToUse.owner.id,
          inviteToUse.owner.name,
          "INVITED_SOMEONE"
        ).catch((err) => console.error("[FEISHU-CONFIRM] Coupon reward failed:", err));
      }

      await logAdminAction({
        adminId: adminUserId,
        action: "ORDER_CONFIRM",
        targetType: "ReservationOrder",
        targetId: order.id,
        payload: {
          orderCode: order.orderCode,
          userId: order.userId,
          eventId: order.eventId,
          amount: order.amount,
          actor: "feishu-bot",
          senderOpenId,
        },
      });

      revalidatePath(`/events/${order.eventId}`);
      revalidatePath("/admin/orders");
      revalidateTag("site-knowledge", { expire: 0 });

      return [
        `✅ 订单 ${order.orderCode} 已确认收款并锁定席位！（#${code}）`,
        `用户：${order.user.name}（${order.user.phone || "无手机"}）`,
        `活动：${order.event.title} | 实收：¥${order.amount}`,
      ].join("\n");
    }

    case "CANCEL_ORDER": {
      const orderId = String(record.payload.orderId);
      const order = await db.reservationOrder.findUnique({
        where: { id: orderId },
        include: { user: { select: { name: true } } },
      });
      if (!order) return `⚠️ 订单不存在（#${code}）。`;
      if (order.status !== "PENDING") {
        return `⚠️ 订单 ${order.orderCode} 当前状态为 ${order.status}，无法取消。`;
      }

      await db.$transaction(async (tx) => {
        const updated = await tx.reservationOrder.updateMany({
          where: { id: orderId, status: "PENDING" },
          data: { status: "CANCELLED" },
        });
        if (updated.count !== 1) {
          throw new Error("订单状态已变化");
        }
        if (order.couponCode) {
          await tx.freeCoupon.updateMany({
            where: { code: order.couponCode, usedForEventId: order.eventId },
            data: { isUsed: false, usedAt: null, usedForEventId: null },
          });
        }
        await tx.eventAttendance.deleteMany({
          where: {
            eventId: order.eventId,
            userId: order.userId,
            status: "PENDING",
          },
        });
      });

      await logAdminAction({
        adminId: adminUserId,
        action: "ORDER_CANCEL",
        targetType: "ReservationOrder",
        targetId: order.id,
        payload: {
          orderCode: order.orderCode,
          userId: order.userId,
          eventId: order.eventId,
          actor: "feishu-bot",
          senderOpenId,
        },
      });

      revalidatePath(`/events/${order.eventId}`);
      revalidatePath("/admin/orders");

      return `✅ 已取消订单 ${order.orderCode}（用户：${order.user.name}，#${code}）。`;
    }

    case "REFUND_ORDER": {
      const orderId = String(record.payload.orderId);
      const mode = record.payload.mode === "forfeit" ? "forfeit" : "refund";
      const targetRefundStatus = mode === "refund" ? "REFUNDED" : "FORFEITED";

      const order = await db.reservationOrder.findUnique({
        where: { id: orderId },
        include: { user: { select: { name: true, refundRealName: true } } },
      });
      if (!order) return `⚠️ 订单不存在（#${code}）。`;

      const updated = await db.reservationOrder.updateMany({
        where: {
          id: orderId,
          status: "CONFIRMED",
          refundStatus: { in: ["ELIGIBLE", "NOT_ELIGIBLE"] },
        },
        data: {
          refundStatus: targetRefundStatus,
          refundedAt: mode === "refund" ? new Date() : null,
          refundOperator: "feishu-bot",
        },
      });

      if (updated.count !== 1) {
        return `⚠️ 订单 ${order.orderCode} 押金状态不满足更新条件（当前：${order.status} / ${order.refundStatus}）。`;
      }

      await logAdminAction({
        adminId: adminUserId,
        action:
          mode === "refund" ? "ORDER_DEPOSIT_REFUND" : "ORDER_DEPOSIT_FORFEIT",
        targetType: "ReservationOrder",
        targetId: order.id,
        payload: {
          orderCode: order.orderCode,
          depositFee: order.depositFee,
          actor: "feishu-bot",
          senderOpenId,
        },
      });

      revalidatePath("/admin/orders");

      return `✅ 订单 ${order.orderCode}（${order.user.name}${order.user.refundRealName ? `/${order.user.refundRealName}` : ""}）已标记为 ${targetRefundStatus}（押金 ¥${order.depositFee}，#${code}）。`;
    }

    case "BROADCAST_EMAIL": {
      const apiKey = process.env.RESEND_API_KEY?.trim();
      if (!apiKey) {
        return "⚠️ 系统未配置 RESEND_API_KEY，无法发送邮件。";
      }

      const subject = String(record.payload.subject);
      const paragraphs = Array.isArray(record.payload.paragraphs)
        ? record.payload.paragraphs.map(String)
        : [];
      const ctaText = String(record.payload.ctaText || "前往饭否查看活动并报名");
      const ctaUrl = String(
        record.payload.ctaUrl || "https://meal-meet.com/events"
      );
      const filter =
        (record.payload.filter as {
          city?: string;
          onlyOnboarded?: boolean;
          onlyNotOnboarded?: boolean;
          onlyNoPhone?: boolean;
          excludeEventId?: string;
        }) ?? {};

      const { recipients, skippedCount } =
        await resolveBroadcastRecipients(filter);
      if (recipients.length === 0) {
        return `⚠️ 执行群发时收件人为空（#${code}）。`;
      }

      const resend = new Resend(apiKey);
      const html = buildBroadcastHtml(paragraphs, ctaText, ctaUrl);
      const text = `${paragraphs.join("\n\n")}\n\n${ctaText}：${ctaUrl}`;

      let sentCount = 0;
      let errorCount = 0;
      const BATCH_SIZE = 100;

      for (let i = 0; i < recipients.length; i += BATCH_SIZE) {
        const chunk = recipients.slice(i, i + BATCH_SIZE);
        const res = await resend.batch.send(
          chunk.map((to) => ({
            from: EMAIL_FROM,
            to,
            subject,
            html,
            text,
          })),
          { batchValidation: "permissive" }
        );
        if (res.error) {
          errorCount += chunk.length;
        } else {
          sentCount += res.data?.data?.length ?? chunk.length;
          errorCount += res.data?.errors?.length ?? 0;
        }
      }

      await logAdminAction({
        adminId: adminUserId,
        action: "BROADCAST_EMAIL",
        targetType: "EmailBroadcast",
        payload: {
          subject,
          ctaUrl,
          filter,
          totalRecipients: recipients.length,
          sentCount,
          skippedCount,
          errorCount,
          actor: "feishu-bot",
          senderOpenId,
        },
      });

      return [
        `✅ 群发邮件已完成！（#${code}）`,
        `主题：${subject}`,
        `发送成功：${sentCount} / ${recipients.length} 封（跳过 ${skippedCount}，失败 ${errorCount}）`,
      ].join("\n");
    }
  }
}
