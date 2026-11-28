import { db } from "@/lib/db";
import { requireAuth } from "@/lib/api-helpers";
import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { checkRateLimit } from "@/lib/rate-limit";

class AttendBusinessError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.name = "AttendBusinessError";
    this.status = status;
  }
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const [{ id }, authResult] = await Promise.all([params, requireAuth()]);
    if (authResult.error) return authResult.error;
    const userId = authResult.userId;

    const ip =
      req.headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim() ||
      req.headers.get("cf-connecting-ip")?.trim() ||
      req.headers.get("x-real-ip")?.trim() ||
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      "unknown";
    const limitKey = `events:attend:${userId}:${ip}`;
    const rateLimit = await checkRateLimit(limitKey, {
      maxRequests: 5,
      windowMs: 60 * 1000,
    });
    if (!rateLimit.allowed) {
      return NextResponse.json(
        { error: "加入或退出活动过于频繁，请稍后再试。" },
        { status: 429, headers: { "Retry-After": String(rateLimit.retryAfter || 60) } }
      );
    }

    const body = await req.json();
    const action = body?.action;

    if (!action || !["join", "leave"].includes(action)) {
      return NextResponse.json({ error: "无效的操作" }, { status: 400 });
    }

    if (action === "join") {
      const attendance = await db.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM "Event" WHERE id = ${id} FOR UPDATE`;

        const event = await tx.event.findUnique({
          where: { id },
          include: {
            _count: {
              select: {
                attendances: { where: { status: "CONFIRMED" } },
              },
            },
          },
        });

        if (!event) {
          throw new AttendBusinessError("活动不存在", 404);
        }

        if (event.creatorId === userId) {
          throw new AttendBusinessError("活动发起人无需报名", 400);
        }

        if (event.status !== "UPCOMING") {
          throw new AttendBusinessError("该活动已无法报名", 400);
        }

        if (event.date <= new Date()) {
          throw new AttendBusinessError("该活动已开始或已结束", 400);
        }

        const existing = await tx.eventAttendance.findUnique({
          where: { eventId_userId: { eventId: id, userId } },
        });

        if (existing && existing.status !== "CANCELLED") {
          throw new AttendBusinessError("你已报名此活动", 409);
        }

        let status: "CONFIRMED" | "PENDING" | "WAITLISTED" = "CONFIRMED";
        if (event._count.attendances >= event.maxAttendees) {
          status = "WAITLISTED";
        } else if (event.priceAmount > 0) {
          status = "PENDING";
        }

        const updatedAttendance = await tx.eventAttendance.upsert({
          where: { eventId_userId: { eventId: id, userId } },
          create: { eventId: id, userId, status },
          update: { status },
        });

        if (status === "CONFIRMED") {
          const confirmedCount = await tx.eventAttendance.count({
            where: { userId, status: "CONFIRMED" },
          });
          if (confirmedCount === 1) {
            await tx.inviteCodeUsage.updateMany({
              where: { newUserId: userId, invitedUserFirstEventAt: null },
              data: { invitedUserFirstEventAt: new Date() },
            });
          }
        }

        return updatedAttendance;
      });

      revalidatePath(`/events/${id}`);
      revalidatePath("/events");

      return NextResponse.json({
        message: "报名成功",
        attendance,
      });
    } else {
      await db.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM "Event" WHERE id = ${id} FOR UPDATE`;

        const [event, attendance] = await Promise.all([
          tx.event.findUnique({
            where: { id },
            select: { creatorId: true },
          }),
          tx.eventAttendance.findUnique({
            where: { eventId_userId: { eventId: id, userId } },
          }),
        ]);

        if (!event) {
          throw new AttendBusinessError("活动不存在", 404);
        }

        if (!attendance) {
          throw new AttendBusinessError("你未报名此活动", 404);
        }

        if (attendance.status === "CANCELLED") {
          throw new AttendBusinessError("你已退出此活动", 400);
        }

        if (event.creatorId === userId) {
          throw new AttendBusinessError("活动发起人无法退出", 400);
        }

        await tx.eventAttendance.update({
          where: { eventId_userId: { eventId: id, userId } },
          data: { status: "CANCELLED" },
        });

        // Cancel any PENDING reservation orders and release their scoped FreeCoupons
        const pendingOrders = await tx.reservationOrder.findMany({
          where: { eventId: id, userId, status: "PENDING" },
          select: { id: true, couponCode: true },
        });

        if (pendingOrders.length > 0) {
          await tx.reservationOrder.updateMany({
            where: { eventId: id, userId, status: "PENDING" },
            data: { status: "CANCELLED" },
          });

          const couponCodes = pendingOrders
            .map((o) => o.couponCode)
            .filter((c): c is string => Boolean(c));

          if (couponCodes.length > 0) {
            await tx.freeCoupon.updateMany({
              where: {
                code: { in: couponCodes },
                usedForEventId: id,
              },
              data: {
                isUsed: false,
                usedAt: null,
                usedForEventId: null,
              },
            });
          }
        }

        if (attendance.status === "CONFIRMED") {
          const waitlisted = await tx.eventAttendance.findFirst({
            where: { eventId: id, status: "WAITLISTED" },
            orderBy: { joinedAt: "asc" },
          });

          if (waitlisted) {
            await tx.eventAttendance.update({
              where: {
                eventId_userId: { eventId: id, userId: waitlisted.userId },
              },
              data: { status: "CONFIRMED" },
            });
          }
        }
      });

      revalidatePath(`/events/${id}`);
      revalidatePath("/events");

      return NextResponse.json({
        message: "已退出活动",
      });
    }
  } catch (error) {
    console.error("Attendance error:", error);
    if (error instanceof AttendBusinessError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    return NextResponse.json(
      { error: "操作失败" },
      { status: 500 }
    );
  }
}
