import { db } from "@/lib/db";
import { requireAdmin, requireAdminOrOpsKey } from "@/lib/api-helpers";
import { NextRequest, NextResponse } from "next/server";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ eventId: string }> }
) {
  try {
    const authResult = await requireAdminOrOpsKey(req);
    if (authResult.error) return authResult.error;

    const { eventId } = await params;

    const event = await db.event.findUnique({
      where: { id: eventId },
      select: {
        id: true,
        title: true,
        city: true,
        address: true,
        date: true,
        status: true,
        maxAttendees: true,
        priceAmount: true,
        estimatedSpend: true,
        attendances: {
          orderBy: { joinedAt: "asc" },
          select: {
            status: true,
            joinedAt: true,
            paidAt: true,
            user: {
              select: {
                id: true,
                name: true,
                phone: true,
                email: true,
                city: true,
                gender: true,
                ageGroup: true,
                refundMethod: true,
                refundAccount: true,
                refundRealName: true,
              },
            },
          },
        },
        reservationOrders: {
          orderBy: { createdAt: "desc" },
          select: {
            id: true,
            userId: true,
            orderCode: true,
            amount: true,
            platformFee: true,
            depositFee: true,
            couponCode: true,
            status: true,
            refundStatus: true,
            createdAt: true,
          },
        },
      },
    });

    if (!event) {
      return NextResponse.json({ error: "活动不存在" }, { status: 404 });
    }

    const orderByUser = new Map<string, (typeof event.reservationOrders)[number]>();
    for (const order of event.reservationOrders) {
      if (!orderByUser.has(order.userId)) {
        orderByUser.set(order.userId, order);
      }
    }

    const attendees = event.attendances.map((a) => {
      const order = orderByUser.get(a.user.id) ?? null;
      return {
        userId: a.user.id,
        name: a.user.name,
        phone: a.user.phone,
        email: a.user.email,
        city: a.user.city,
        gender: a.user.gender,
        ageGroup: a.user.ageGroup,
        attendanceStatus: a.status,
        joinedAt: a.joinedAt,
        orderCode: order?.orderCode ?? null,
        orderStatus: order?.status ?? null,
        amount: order?.amount ?? null,
        refundMethod: a.user.refundMethod,
        refundRealName: a.user.refundRealName,
      };
    });

    return NextResponse.json({
      event: {
        id: event.id,
        title: event.title,
        city: event.city,
        address: event.address,
        date: event.date,
        status: event.status,
        maxAttendees: event.maxAttendees,
        priceAmount: event.priceAmount,
        estimatedSpend: event.estimatedSpend,
      },
      summary: {
        total: attendees.length,
        confirmed: attendees.filter((a) => a.attendanceStatus === "CONFIRMED").length,
        pending: attendees.filter((a) => a.attendanceStatus === "PENDING").length,
        waitlisted: attendees.filter((a) => a.attendanceStatus === "WAITLISTED").length,
        withPhone: attendees.filter((a) => Boolean(a.phone)).length,
      },
      attendees,
    });
  } catch (error) {
    console.error("Fetch event attendees error:", error);
    return NextResponse.json(
      { error: "获取活动报名名单失败" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ eventId: string }> }
) {
  try {
    const admin = await requireAdmin();
    if (admin.error) return admin.error;

    const { eventId } = await params;

    // Prisma onDelete: Cascade handles EventAttendance, Message, Rating.
    // Report and FreeCoupon use onDelete: SetNull (safe — they persist
    // without the event reference).
    await db.event.delete({ where: { id: eventId } });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Delete event error:", error);
    return NextResponse.json(
      { error: "删除活动失败" },
      { status: 500 }
    );
  }
}
