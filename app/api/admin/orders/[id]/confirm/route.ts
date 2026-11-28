import { db } from "@/lib/db";
import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/api-helpers";
import { issueCoupon } from "@/lib/coupon";
import { logAdminAction } from "@/lib/admin-audit";

class OrderConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "OrderConflictError";
  }
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: orderId } = await params;
    const auth = await requireAdmin();
    if (auth.error) return auth.error;

    const { action } = await req.json();

    if (!action || !["confirm", "cancel"].includes(action)) {
      return NextResponse.json({ error: "无效的操作" }, { status: 400 });
    }

    const order = await db.reservationOrder.findUnique({
      where: { id: orderId },
    });

    if (!order) {
      return NextResponse.json({ error: "订单不存在" }, { status: 404 });
    }

    if (order.status !== "PENDING") {
      return NextResponse.json(
        { error: `订单当前状态为 ${order.status}，无法重复处理` },
        { status: 409 }
      );
    }

    if (action === "confirm") {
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
        // 1. Atomic PENDING -> CONFIRMED transition guard
        const updated = await tx.reservationOrder.updateMany({
          where: { id: orderId, status: "PENDING" },
          data: { status: "CONFIRMED" },
        });
        if (updated.count !== 1) {
          throw new OrderConflictError("订单已被其他管理员处理，请刷新页面");
        }

        // 2. Confirm the attendance
        await tx.eventAttendance.upsert({
          where: {
            eventId_userId: {
              eventId: order.eventId,
              userId: order.userId,
            },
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

        // 3. Ensure the coupon is marked used for this event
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

        // 4. If it was an invite code, create InviteCodeUsage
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
        try {
          await issueCoupon(
            inviteToUse.ownerId,
            inviteToUse.owner.name,
            "INVITED_SOMEONE"
          );
        } catch (couponError) {
          console.error("Failed to issue referral coupon:", couponError);
        }
      }

      revalidatePath(`/events/${order.eventId}`);
      revalidatePath("/events");

      await logAdminAction({
        adminId: auth.userId,
        action: "ORDER_CONFIRM",
        targetType: "ReservationOrder",
        targetId: orderId,
        payload: {
          eventId: order.eventId,
          userId: order.userId,
          amount: order.amount,
          orderCode: order.orderCode,
          couponCode: order.couponCode,
        },
      });

      return NextResponse.json({
        message: "订单确认成功，用户名额已激活",
        status: "CONFIRMED",
      });
    } else {
      await db.$transaction(async (tx) => {
        const updated = await tx.reservationOrder.updateMany({
          where: { id: orderId, status: "PENDING" },
          data: { status: "CANCELLED" },
        });
        if (updated.count !== 1) {
          throw new OrderConflictError("订单已被其他管理员处理，请刷新页面");
        }

        await tx.eventAttendance.updateMany({
          where: {
            eventId: order.eventId,
            userId: order.userId,
          },
          data: {
            status: "CANCELLED",
          },
        });

        // Scope coupon restoration strictly to coupons locked for this event
        if (order.couponCode) {
          await tx.freeCoupon.updateMany({
            where: {
              code: order.couponCode,
              usedForEventId: order.eventId,
            },
            data: {
              isUsed: false,
              usedAt: null,
              usedForEventId: null,
            },
          });
        }
      });

      revalidatePath(`/events/${order.eventId}`);
      revalidatePath("/events");

      await logAdminAction({
        adminId: auth.userId,
        action: "ORDER_CANCEL",
        targetType: "ReservationOrder",
        targetId: orderId,
        payload: {
          eventId: order.eventId,
          userId: order.userId,
          amount: order.amount,
          orderCode: order.orderCode,
          couponCode: order.couponCode,
        },
      });

      return NextResponse.json({
        message: "订单取消成功，用户预订名额与优惠券已释放",
        status: "CANCELLED",
      });
    }
  } catch (error) {
    if (error instanceof OrderConflictError) {
      return NextResponse.json({ error: error.message }, { status: 409 });
    }
    console.error("Confirm order error:", error);
    return NextResponse.json(
      { error: "对账操作失败" },
      { status: 500 }
    );
  }
}
