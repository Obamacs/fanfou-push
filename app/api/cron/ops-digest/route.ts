import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAdminOrOpsKey } from "@/lib/api-helpers";
import { logAdminAction } from "@/lib/admin-audit";
import { sendOpsNotification } from "@/lib/alert";
import { fetchResendEmailStats } from "@/lib/resend-stats";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

const CST_OFFSET_MS = 8 * 60 * 60 * 1000;

function formatShanghaiDateTime(date: Date): string {
  const cst = new Date(date.getTime() + CST_OFFSET_MS);
  const mm = String(cst.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(cst.getUTCDate()).padStart(2, "0");
  const hh = String(cst.getUTCHours()).padStart(2, "0");
  const mi = String(cst.getUTCMinutes()).padStart(2, "0");
  return `${mm}-${dd} ${hh}:${mi}`;
}

function getShanghaiTodayString(): string {
  return new Date(Date.now() + CST_OFFSET_MS).toISOString().slice(0, 10);
}

/**
 * GET /api/cron/ops-digest
 * Automated operational digest pushed to Feishu.
 * Query params:
 * - mode: "daily" | "weekly" (default: "daily")
 * - dryRun: "true" | "false" (default: "false")
 */
export async function GET(req: NextRequest) {
  const authResult = await requireAdminOrOpsKey(req, { allowCronSecret: true });
  if (authResult.error) return authResult.error;

  try {
    const { searchParams } = new URL(req.url);
    const mode = searchParams.get("mode") === "weekly" ? "weekly" : "daily";
    const dryRun = searchParams.get("dryRun") === "true";
    const windowDays = mode === "weekly" ? 7 : 1;
    const since = new Date(Date.now() - windowDays * 24 * 60 * 60 * 1000);

    const [
      totalActive,
      totalOnboarded,
      newUsers,
      upcomingEventsRaw,
      completedInWindow,
      pendingOrdersCount,
      eligibleRefundsCount,
      openReportsCount,
      recentReviews,
      emailStats,
    ] = await Promise.all([
      db.user.count({ where: { isActive: true, isBanned: false } }),
      db.user.count({
        where: { isActive: true, isBanned: false, isOnboarded: true },
      }),
      db.user.findMany({
        where: {
          isActive: true,
          isBanned: false,
          createdAt: { gte: since },
        },
        select: { phone: true, email: true, city: true, isOnboarded: true },
      }),
      db.event.findMany({
        where: { status: { in: ["UPCOMING", "ONGOING"] } },
        orderBy: { date: "asc" },
        take: 10,
        select: {
          id: true,
          title: true,
          city: true,
          date: true,
          maxAttendees: true,
          attendances: {
            where: { status: { not: "CANCELLED" } },
            orderBy: { joinedAt: "asc" },
            select: {
              status: true,
              user: { select: { name: true, phone: true, refundRealName: true } },
            },
          },
        },
      }),
      db.event.findMany({
        where: { status: "COMPLETED", date: { gte: since } },
        orderBy: { date: "desc" },
        take: 10,
        select: {
          title: true,
          city: true,
          _count: { select: { attendances: true, reviews: true } },
          reviews: { select: { score: true } },
        },
      }),
      db.reservationOrder.count({ where: { status: "PENDING" } }),
      db.reservationOrder.count({ where: { refundStatus: "ELIGIBLE" } }),
      db.report.count({ where: { status: { in: ["OPEN", "REVIEWING"] } } }),
      db.eventReview.findMany({
        where: { createdAt: { gte: since } },
        orderBy: { createdAt: "desc" },
        take: 5,
        select: {
          score: true,
          comment: true,
          event: { select: { title: true } },
        },
      }),
      fetchResendEmailStats({
        days: windowDays,
        maxPages: 3,
        includeItems: false,
      }),
    ]);

    const onboardingRate =
      totalActive > 0 ? ((totalOnboarded / totalActive) * 100).toFixed(1) : "0.0";
    const newPhone = newUsers.filter((u) => Boolean(u.phone)).length;
    const newEmail = newUsers.filter((u) => !u.phone && Boolean(u.email)).length;

    const todayStr = getShanghaiTodayString();
    const title =
      mode === "weekly"
        ? `周度运营复盘 (${todayStr})`
        : `每日运营巡检 (${todayStr})`;

    const lines: string[] = [
      `📊 统计周期：近 ${windowDays} 天`,
      `👥 用户大盘：活跃 ${totalActive} 人 | 已完善资料 ${totalOnboarded} 人 (${onboardingRate}%)`,
      `🆕 新增注册：${newUsers.length} 人（手机 ${newPhone} / 邮箱 ${newEmail}）`,
      "",
    ];

    if (upcomingEventsRaw.length === 0) {
      lines.push("📅 待开始活动：0 场");
      lines.push("⚠️ 提醒：当前线上暂无待开始活动，建议尽快通过 Agent 发布本周四活动。");
    } else {
      lines.push(`📅 待开始活动：${upcomingEventsRaw.length} 场`);
      for (const ev of upcomingEventsRaw) {
        const confirmed = ev.attendances.filter((a) => a.status === "CONFIRMED").length;
        const pending = ev.attendances.filter((a) => a.status === "PENDING").length;
        const remaining = Math.max(ev.maxAttendees - confirmed, 0);
        lines.push(
          `  • [${ev.city}] ${ev.title} (${formatShanghaiDateTime(ev.date)})：已确认 ${confirmed}/${ev.maxAttendees}，待确认 ${pending}，余 ${remaining} 位`
        );
        for (const att of ev.attendances.slice(0, 8)) {
          lines.push(
            `     └ ${att.user.name}${att.user.refundRealName ? `(${att.user.refundRealName})` : ""} | ${att.user.phone || "无手机"} | ${att.status}`
          );
        }
      }
    }

    if (mode === "weekly" && completedInWindow.length > 0) {
      lines.push("");
      lines.push(`🍽️ 近 7 天完成活动：${completedInWindow.length} 场`);
      for (const ev of completedInWindow) {
        const avg =
          ev.reviews.length > 0
            ? (
                ev.reviews.reduce((s, r) => s + r.score, 0) / ev.reviews.length
              ).toFixed(1)
            : "暂无评分";
        lines.push(
          `  • [${ev.city}] ${ev.title}：参与 ${ev._count.attendances} 人，评价 ${ev._count.reviews} 条（均分 ${avg}）`
        );
      }
    }

    lines.push("");
    lines.push(
      `📌 待办提醒：待确认订单 ${pendingOrdersCount} 笔 | 待退押金 ${eligibleRefundsCount} 笔 | 未处理举报 ${openReportsCount} 条`
    );

    if (recentReviews.length > 0) {
      lines.push(`💬 新增评价：${recentReviews.length} 条`);
      for (const r of recentReviews.slice(0, 3)) {
        const snippet = r.comment ? r.comment.slice(0, 40) : "（无文字评论）";
        lines.push(`  • ${r.event.title} [${r.score}★]：${snippet}`);
      }
    }

    if (emailStats.available) {
      const statusText =
        Object.keys(emailStats.byStatus).length > 0
          ? Object.entries(emailStats.byStatus)
              .map(([k, v]) => `${k}:${v}`)
              .join(", ")
          : "无发送";
      lines.push(`📧 近 ${windowDays} 天邮件：共 ${emailStats.total} 封（${statusText}）`);
    }

    const digestText = lines.join("\n");
    let feishuSent = false;

    if (!dryRun) {
      feishuSent = await sendOpsNotification(title, digestText);
      await logAdminAction({
        adminId: authResult.userId,
        action: "OPS_DIGEST_SENT",
        targetType: "OpsDigest",
        payload: {
          mode,
          windowDays,
          feishuSent,
          upcomingEventsCount: upcomingEventsRaw.length,
          pendingOrdersCount,
          eligibleRefundsCount,
          openReportsCount,
          actor: authResult.actor,
        },
      });
    }

    return NextResponse.json({
      success: true,
      mode,
      dryRun,
      feishuSent,
      title,
      digest: digestText,
    });
  } catch (error) {
    console.error("[Cron OpsDigest] Error:", error);
    return NextResponse.json(
      { error: "生成或推送运营简报失败" },
      { status: 500 }
    );
  }
}
