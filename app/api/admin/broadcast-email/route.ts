import { NextRequest, NextResponse } from "next/server";
import { Resend } from "resend";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { requireAdminOrOpsKey } from "@/lib/api-helpers";
import { logAdminAction } from "@/lib/admin-audit";
import { EMAIL_FROM } from "@/lib/email";
import { fetchResendEmailStats } from "@/lib/resend-stats";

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

/**
 * GET /api/admin/broadcast-email
 * Query Resend email delivery history & broadcast audit logs.
 * Optional query params:
 * - date=YYYY-MM-DD (Asia/Shanghai calendar date)
 * - days=N (last N days, ignored when date is set)
 * - includeItems=false (omit per-email rows for compact summary)
 */
export async function GET(req: NextRequest) {
  const authResult = await requireAdminOrOpsKey(req, { allowCronSecret: true });
  if (authResult.error) return authResult.error;

  try {
    const { searchParams } = new URL(req.url);
    const dateParam = searchParams.get("date");
    const daysParam = searchParams.get("days");
    const includeItems = searchParams.get("includeItems") !== "false";

    if (dateParam && !/^\d{4}-\d{2}-\d{2}$/.test(dateParam)) {
      return NextResponse.json(
        { error: "date 参数格式必须为 YYYY-MM-DD" },
        { status: 400 }
      );
    }

    const days =
      daysParam && !Number.isNaN(Number(daysParam))
        ? Math.min(Math.max(Number(daysParam), 1), 90)
        : dateParam
          ? null
          : 14;

    const [resendStats, auditHistory] = await Promise.all([
      fetchResendEmailStats({
        date: dateParam,
        days,
        maxPages: 10,
        includeItems,
      }),
      db.adminAuditLog.findMany({
        where: { action: "BROADCAST_EMAIL" },
        orderBy: { createdAt: "desc" },
        take: 20,
      }),
    ]);

    return NextResponse.json({
      query: { date: dateParam, days },
      resend: resendStats,
      broadcastAuditLogs: auditHistory,
    });
  } catch (error) {
    console.error("[Broadcast Email GET] Error:", error);
    return NextResponse.json(
      { error: "查询邮件发送记录失败" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const authResult = await requireAdminOrOpsKey(req, { allowCronSecret: true });
  if (authResult.error) return authResult.error;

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

    // Optional audience targeting filters
    const filter =
      body.filter && typeof body.filter === "object"
        ? (body.filter as {
            city?: string;
            onlyOnboarded?: boolean;
            onlyNotOnboarded?: boolean;
            onlyNoPhone?: boolean;
            excludeEventId?: string;
          })
        : {};

    if (!subject || rawParagraphs.length === 0) {
      return NextResponse.json(
        { error: "请提供邮件主题 (subject) 和正文内容 (paragraphs/content)" },
        { status: 400 }
      );
    }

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

    if (dryRun) {
      return NextResponse.json({
        dryRun: true,
        filter,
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

    await logAdminAction({
      adminId: authResult.userId,
      action: "BROADCAST_EMAIL",
      targetType: "EmailBroadcast",
      payload: {
        subject,
        ctaUrl,
        filter,
        totalRecipients: recipients.length,
        sentCount,
        skippedCount,
        errorCount: errors.length,
        actor: authResult.actor,
      },
    });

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
