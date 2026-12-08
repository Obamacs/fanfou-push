import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAdminOrOpsKey } from "@/lib/api-helpers";
import { sendOpsNotification } from "@/lib/alert";
import { fetchResendEmailStats } from "@/lib/resend-stats";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

function maskPhone(phone: string | null): string | null {
  if (!phone) return null;
  if (phone.length < 7) return phone;
  return `${phone.slice(0, 3)}****${phone.slice(-4)}`;
}

/**
 * GET /api/admin/ops-summary
 * Unified operational intelligence endpoint for Agent & Admin monitoring.
 * Query params:
 * - days: lookback window in days (1-90, default 7)
 * - includeEmails: "true" | "false" (default "true")
 * - notifyFeishu: "true" | "false" (default "false")
 */
export async function GET(req: NextRequest) {
  const authResult = await requireAdminOrOpsKey(req, { allowCronSecret: true });
  if (authResult.error) return authResult.error;

  try {
    const { searchParams } = new URL(req.url);
    const daysRaw = Number(searchParams.get("days") || "7");
    const windowDays = Number.isNaN(daysRaw)
      ? 7
      : Math.min(Math.max(Math.floor(daysRaw), 1), 90);
    const includeEmails = searchParams.get("includeEmails") !== "false";
    const notifyFeishu = searchParams.get("notifyFeishu") === "true";

    const since = new Date(Date.now() - windowDays * 24 * 60 * 60 * 1000);

    const [
      totalActive,
      totalOnboarded,
      phoneUsers,
      emailUsers,
      recentUsers,
      cityGroups,
      upcomingEventsRaw,
      completedEventsRaw,
      pendingOrders,
      eligibleRefundOrders,
      openReports,
      recentReviews,
      recentAuditLogs,
      emailStats,
    ] = await Promise.all([
      db.user.count({ where: { isActive: true, isBanned: false } }),
      db.user.count({
        where: { isActive: true, isBanned: false, isOnboarded: true },
      }),
      db.user.count({
        where: { isActive: true, isBanned: false, phone: { not: null } },
      }),
      db.user.count({
        where: { isActive: true, isBanned: false, email: { not: null } },
      }),
      db.user.findMany({
        where: {
          isActive: true,
          isBanned: false,
          createdAt: { gte: since },
        },
        orderBy: { createdAt: "desc" },
        take: 50,
        select: {
          id: true,
          name: true,
          city: true,
          email: true,
          phone: true,
          isOnboarded: true,
          createdAt: true,
        },
      }),
      db.user.groupBy({
        by: ["city"],
        where: { isActive: true, isBanned: false, city: { not: null } },
        _count: { _all: true },
      }),
      db.event.findMany({
        where: { status: { in: ["UPCOMING", "ONGOING"] } },
        orderBy: { date: "asc" },
        take: 20,
        select: {
          id: true,
          title: true,
          city: true,
          type: true,
          date: true,
          status: true,
          maxAttendees: true,
          priceAmount: true,
          estimatedCuisine: true,
          estimatedSpend: true,
          attendances: {
            select: { status: true },
          },
        },
      }),
      db.event.findMany({
        where: { status: "COMPLETED" },
        orderBy: { date: "desc" },
        take: 5,
        select: {
          id: true,
          title: true,
          city: true,
          date: true,
          maxAttendees: true,
          _count: {
            select: { attendances: true, reviews: true },
          },
          reviews: {
            select: { score: true },
          },
        },
      }),
      db.reservationOrder.findMany({
        where: { status: "PENDING" },
        orderBy: { createdAt: "desc" },
        take: 20,
        select: {
          id: true,
          orderCode: true,
          amount: true,
          createdAt: true,
          user: { select: { name: true, city: true } },
          event: { select: { title: true, date: true } },
        },
      }),
      db.reservationOrder.findMany({
        where: { refundStatus: "ELIGIBLE" },
        orderBy: { createdAt: "desc" },
        take: 20,
        select: {
          id: true,
          orderCode: true,
          depositFee: true,
          createdAt: true,
          user: {
            select: { name: true, refundMethod: true, refundRealName: true },
          },
          event: { select: { title: true, date: true } },
        },
      }),
      db.report.findMany({
        where: { status: { in: ["OPEN", "REVIEWING"] } },
        orderBy: { createdAt: "desc" },
        take: 20,
        select: {
          id: true,
          reason: true,
          status: true,
          createdAt: true,
          reportedBy: { select: { name: true } },
          reportedUser: { select: { name: true } },
        },
      }),
      db.eventReview.findMany({
        where: { createdAt: { gte: since } },
        orderBy: { createdAt: "desc" },
        take: 20,
        select: {
          id: true,
          score: true,
          comment: true,
          createdAt: true,
          user: { select: { name: true } },
          event: { select: { title: true, city: true } },
        },
      }),
      db.adminAuditLog.findMany({
        orderBy: { createdAt: "desc" },
        take: 10,
        select: {
          id: true,
          action: true,
          targetType: true,
          targetId: true,
          payload: true,
          createdAt: true,
        },
      }),
      includeEmails
        ? fetchResendEmailStats({
            days: windowDays,
            maxPages: 5,
            includeItems: false,
          })
        : Promise.resolve(null),
    ]);

    const upcomingEvents = upcomingEventsRaw.map((ev) => {
      let confirmedCount = 0;
      let pendingCount = 0;
      let waitlistedCount = 0;
      for (const a of ev.attendances) {
        if (a.status === "CONFIRMED") confirmedCount++;
        else if (a.status === "PENDING") pendingCount++;
        else if (a.status === "WAITLISTED") waitlistedCount++;
      }
      return {
        id: ev.id,
        title: ev.title,
        city: ev.city,
        type: ev.type,
        date: ev.date,
        status: ev.status,
        maxAttendees: ev.maxAttendees,
        priceAmount: ev.priceAmount,
        estimatedCuisine: ev.estimatedCuisine,
        estimatedSpend: ev.estimatedSpend,
        confirmedCount,
        pendingCount,
        waitlistedCount,
        seatsRemaining: Math.max(ev.maxAttendees - confirmedCount, 0),
      };
    });

    const recentlyCompleted = completedEventsRaw.map((ev) => {
      const avgScore =
        ev.reviews.length > 0
          ? Number(
              (
                ev.reviews.reduce((sum, r) => sum + r.score, 0) /
                ev.reviews.length
              ).toFixed(2)
            )
          : null;
      return {
        id: ev.id,
        title: ev.title,
        city: ev.city,
        date: ev.date,
        attendanceCount: ev._count.attendances,
        reviewCount: ev._count.reviews,
        averageScore: avgScore,
      };
    });

    const newPhoneCount = recentUsers.filter((u) => Boolean(u.phone)).length;
    const newEmailCount = recentUsers.filter((u) => !u.phone && Boolean(u.email)).length;

    const cityBreakdown = cityGroups
      .filter((g) => g.city)
      .map((g) => ({ city: g.city as string, count: g._count._all }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 15);

    const onboardingRate =
      totalActive > 0
        ? Number(((totalOnboarded / totalActive) * 100).toFixed(1))
        : 0;

    let feishuNotified = false;
    if (notifyFeishu) {
      const lines = [
        `统计周期：近 ${windowDays} 天`,
        `活跃用户：${totalActive}（已完善资料 ${totalOnboarded} / ${onboardingRate}%）`,
        `新增注册：${recentUsers.length} 人（手机 ${newPhoneCount} / 邮箱 ${newEmailCount}）`,
        `即将开始活动：${upcomingEvents.length} 场`,
        ...upcomingEvents
          .slice(0, 5)
          .map(
            (e) =>
              `  - [${e.city}] ${e.title}：已确认 ${e.confirmedCount}/${e.maxAttendees}（余 ${e.seatsRemaining} 位）`
          ),
        `待确认订单：${pendingOrders.length} 笔 | 待退押金：${eligibleRefundOrders.length} 笔 | 待处理举报：${openReports.length} 条`,
      ];
      if (emailStats?.available) {
        lines.push(
          `近 ${windowDays} 天邮件：共 ${emailStats.total} 封（${Object.entries(
            emailStats.byStatus
          )
            .map(([k, v]) => `${k}:${v}`)
            .join(", ")}）`
        );
      }
      feishuNotified = await sendOpsNotification(
        `近 ${windowDays} 天数据巡检`,
        lines.join("\n")
      );
    }

    return NextResponse.json({
      generatedAt: new Date().toISOString(),
      windowDays,
      actor: authResult.actor,
      users: {
        totalActive,
        totalOnboarded,
        onboardingRate,
        phoneUsers,
        emailUsers,
        newInWindow: recentUsers.length,
        newByAuthMethod: {
          phone: newPhoneCount,
          email: newEmailCount,
        },
        cityBreakdown,
        recentSignups: recentUsers.slice(0, 20).map((u) => ({
          id: u.id,
          name: u.name,
          city: u.city,
          authMethod: u.phone ? "phone" : "email",
          phone: maskPhone(u.phone),
          isOnboarded: u.isOnboarded,
          createdAt: u.createdAt,
        })),
      },
      events: {
        upcomingCount: upcomingEvents.length,
        upcoming: upcomingEvents,
        recentlyCompleted,
      },
      orders: {
        pendingCount: pendingOrders.length,
        eligibleRefundCount: eligibleRefundOrders.length,
        pendingOrders,
        eligibleRefundOrders,
      },
      safetyAndFeedback: {
        openReportsCount: openReports.length,
        openReports,
        recentReviewsCount: recentReviews.length,
        recentReviews,
      },
      emails: emailStats,
      recentAuditLogs,
      feishuNotified,
    });
  } catch (error) {
    console.error("[Ops Summary] Error:", error);
    return NextResponse.json(
      { error: "获取运营汇总数据失败" },
      { status: 500 }
    );
  }
}
