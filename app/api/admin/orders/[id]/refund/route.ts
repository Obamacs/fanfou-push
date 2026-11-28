import { db } from "@/lib/db";
import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { requireAdmin, logAuditEvent } from "@/lib/permissions";
import { z } from "zod";

const refundRequestSchema = z.object({
  action: z.enum(["refund", "forfeit"]),
  reason: z.string().min(5, "原因至少5个字").max(500, "原因不能超过500字").optional(),
});

class RefundConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RefundConflictError";
  }
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authResult = await requireAdmin();
    if (!authResult.success) {
      return authResult.error;
    }

    const adminUserId = authResult.auth.userId;
    const { id: orderId } = await params;

    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: "请求体格式无效" }, { status: 400 });
    }

    const validation = refundRequestSchema.safeParse(body);
    if (!validation.success) {
      const errors: Record<string, string> = {};
      validation.error.issues.forEach((issue) => {
        const path = issue.path.join(".");
        errors[path] = issue.message;
      });
      return NextResponse.json(
        { error: "数据验证失败", details: errors },
        { status: 400 }
      );
    }

    const { action, reason } = validation.data;

    const [order, adminUser] = await Promise.all([
      db.reservationOrder.findUnique({
        where: { id: orderId },
        include: {
          user: { select: { email: true, name: true } },
          event: { select: { id: true, title: true } },
        },
      }),
      db.user.findUnique({
        where: { id: adminUserId },
        select: { email: true, name: true },
      }),
    ]);

    if (!order) {
      return NextResponse.json({ error: "订单不存在" }, { status: 404 });
    }

    if (order.status !== "CONFIRMED") {
      return NextResponse.json(
        { error: "该订单尚未确认支付，无法处理保证金退还" },
        { status: 400 }
      );
    }

    if (order.refundStatus === "REFUNDED" || order.refundStatus === "FORFEITED") {
      return NextResponse.json(
        { error: `保证金已处理完毕，当前状态为 ${order.refundStatus}` },
        { status: 409 }
      );
    }

    const operator = adminUser?.name || adminUser?.email || "ADMIN";
    const targetRefundStatus = action === "refund" ? "REFUNDED" : "FORFEITED";
    const refundedAt = action === "refund" ? new Date() : null;

    const result = await db.$transaction(async (tx) => {
      const updated = await tx.reservationOrder.updateMany({
        where: {
          id: orderId,
          status: "CONFIRMED",
          refundStatus: { in: ["ELIGIBLE", "NOT_ELIGIBLE"] },
        },
        data: {
          refundStatus: targetRefundStatus,
          refundedAt,
          refundOperator: operator,
        },
      });

      if (updated.count !== 1) {
        throw new RefundConflictError("保证金状态已变更，请刷新后重试");
      }

      return tx.reservationOrder.findUniqueOrThrow({ where: { id: orderId } });
    });

    await logAuditEvent(
      adminUserId,
      action === "refund" ? "ORDER_DEPOSIT_REFUND" : "ORDER_DEPOSIT_FORFEIT",
      "ReservationOrder",
      orderId,
      {
        eventId: order.eventId,
        eventTitle: order.event.title,
        userId: order.userId,
        userName: order.user.name || order.user.email,
        depositFee: order.depositFee,
        action,
        reason: reason || "未提供",
        operator,
      }
    );

    revalidatePath(`/events/${order.eventId}`);

    const message =
      action === "refund"
        ? "保证金退还记录已登记成功！"
        : "保证金没收成功，已扣减该放鸽子用户的保证金！";

    return NextResponse.json({
      success: true,
      message,
      refundStatus: result.refundStatus,
      data: {
        orderId: result.id,
        eventId: result.eventId,
        userId: result.userId,
        refundedAt: result.refundedAt,
        operator,
      },
    });
  } catch (error) {
    if (error instanceof RefundConflictError) {
      return NextResponse.json({ error: error.message }, { status: 409 });
    }
    console.error("Refund/Forfeit order error:", error);
    return NextResponse.json(
      { error: "处理保证金对账失败" },
      { status: 500 }
    );
  }
}
