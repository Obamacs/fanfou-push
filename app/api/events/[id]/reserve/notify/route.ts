import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/api-helpers";
import { checkRateLimit } from "@/lib/rate-limit";
import { db } from "@/lib/db";
import { sendOpsNotification } from "@/lib/alert";

export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const [{ id: eventId }, authResult] = await Promise.all([
      params,
      requireAuth(),
    ]);
    if (authResult.error) return authResult.error;
    const userId = authResult.userId;

    const rate = await checkRateLimit(`reserve-notify:${userId}:${eventId}`, {
      maxRequests: 2,
      windowMs: 5 * 60 * 1000,
    });
    if (!rate.allowed) {
      return NextResponse.json(
        {
          ok: true,
          message: "我们已收到您的付款提醒，管理员正在核对中，请耐心稍候。",
        },
        { status: 200 }
      );
    }

    const order = await db.reservationOrder.findFirst({
      where: {
        eventId,
        userId,
        status: "PENDING",
      },
      orderBy: { createdAt: "desc" },
      include: {
        event: { select: { title: true, city: true, date: true } },
        user: { select: { name: true, phone: true, email: true } },
      },
    });

    if (!order) {
      return NextResponse.json(
        { error: "未找到待核对的付款订单，可能已确认或已取消" },
        { status: 404 }
      );
    }

    const maskedPhone =
      order.user.phone && order.user.phone.length === 11
        ? `${order.user.phone.slice(0, 3)}****${order.user.phone.slice(7)}`
        : order.user.phone || order.user.email || "未留联系方式";

    const lines = [
      `💰 用户已点击「完成扫码付款」，请尽快核对账单并锁座：`,
      `• 对账备注码：${order.orderCode}`,
      `• 应付总额：¥${order.amount}（报名服务费 ¥${order.platformFee} + 可退押金 ¥${order.depositFee}）`,
      `• 活动：[${order.event.city}] ${order.event.title}`,
      `• 用户：${order.user.name}（${maskedPhone}）`,
      order.couponCode ? `• 已用抵扣码：${order.couponCode}` : null,
      `• 核对入口：https://meal-meet.com/admin/orders`,
    ]
      .filter(Boolean)
      .join("\n");

    const notified = await sendOpsNotification(
      `收款核对提醒 · ${order.orderCode}（¥${order.amount}）`,
      lines
    );

    return NextResponse.json({
      ok: true,
      notified,
      orderCode: order.orderCode,
      message: "已通知管理员核对您的转账，核实后将为您正式锁定席位！",
    });
  } catch (error) {
    console.error("[Reserve Notify] Error:", error);
    return NextResponse.json(
      { error: "发送提醒失败，请稍后重试或联系管理员" },
      { status: 500 }
    );
  }
}
