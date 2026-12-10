import { db } from "@/lib/db";
import { requireAuth } from "@/lib/api-helpers";
import { getCachedRuntimeSettings } from "@/lib/cached-queries";
import { computeBasePlatformFee } from "@/lib/payment-utils";
import { sendOpsNotification } from "@/lib/alert";
import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";

const SYSTEM_PROMO_CODES = ["MEAL2026", "WELCOME", "TIMELEFT", "FANFOU"];

class ReserveBusinessError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.name = "ReserveBusinessError";
    this.status = status;
  }
}

async function generateUniqueOrderCode(): Promise<string> {
  let attempts = 0;
  while (attempts < 10) {
    const code = `MM${Math.floor(100000 + Math.random() * 900000)}`;
    const existing = await db.reservationOrder.findUnique({
      where: { orderCode: code },
      select: { id: true },
    });
    if (!existing) {
      return code;
    }
    attempts++;
  }
  return `MM${Math.floor(10000000 + Math.random() * 90000000)}`;
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const [{ id: eventId }, authResult] = await Promise.all([
      params,
      requireAuth(),
    ]);
    if (authResult.error) return authResult.error;
    const userId = authResult.userId;

    let couponCode: string | null = null;
    let phone: string | null = null;
    let refundMethod: string | null = null;
    let refundAccount: string | null = null;
    let refundRealName: string | null = null;
    try {
      const body = await req.json();
      if (typeof body?.couponCode === "string" && body.couponCode.trim()) {
        couponCode = body.couponCode.trim().toUpperCase();
      }
      if (typeof body?.phone === "string" && body.phone.trim()) {
        phone = body.phone.replace(/\D/g, "").trim();
      }
      if (typeof body?.refundMethod === "string" && body.refundMethod.trim()) {
        refundMethod = body.refundMethod.trim().toUpperCase();
      }
      if (typeof body?.refundAccount === "string" && body.refundAccount.trim()) {
        refundAccount = body.refundAccount.trim();
      }
      if (typeof body?.refundRealName === "string" && body.refundRealName.trim()) {
        refundRealName = body.refundRealName.trim();
      }
    } catch {
      // Body might be empty
    }

    if (phone && !/^1[3-9]\d{9}$/.test(phone)) {
      return NextResponse.json({ error: "请输入有效的 11 位中国大陆手机号" }, { status: 400 });
    }
    if (refundAccount && refundAccount.length > 100) {
      return NextResponse.json({ error: "退款账号长度不能超过100字" }, { status: 400 });
    }
    if (refundRealName && refundRealName.length > 50) {
      return NextResponse.json({ error: "真实姓名长度不能超过50字" }, { status: 400 });
    }

    const [event, existingAttendance, runtimeSettings, user] = await Promise.all([
      db.event.findUnique({
        where: { id: eventId },
        include: {
          _count: {
            select: { attendances: { where: { status: "CONFIRMED" } } },
          },
        },
      }),
      db.eventAttendance.findUnique({
        where: { eventId_userId: { eventId, userId } },
        select: { status: true },
      }),
      getCachedRuntimeSettings(),
      db.user.findUnique({
        where: { id: userId },
        select: {
          name: true,
          email: true,
          role: true,
          phone: true,
          isPro: true,
          proExpireAt: true,
          subscriptionStatus: true,
          refundMethod: true,
          refundAccount: true,
          refundRealName: true,
        },
      }),
    ]);

    if (!event) {
      return NextResponse.json({ error: "活动不存在" }, { status: 404 });
    }

    if (event.status !== "UPCOMING") {
      return NextResponse.json({ error: "该活动已无法报名" }, { status: 400 });
    }

    const now = new Date();
    if (event.date <= now) {
      return NextResponse.json({ error: "该活动已开始或已结束" }, { status: 400 });
    }

    if (event.creatorId === userId) {
      return NextResponse.json({ error: "活动发起人无需报名" }, { status: 400 });
    }

    if (existingAttendance && existingAttendance.status === "CONFIRMED") {
      return NextResponse.json({ error: "你已报名且确认此活动" }, { status: 409 });
    }

    if (event._count.attendances >= event.maxAttendees) {
      return NextResponse.json(
        { error: "活动人数已满，无法申请付款通道" },
        { status: 400 }
      );
    }

    const currentPhone = phone || user?.phone || null;
    const currentRefundMethod = refundMethod || user?.refundMethod;
    const currentRefundAccount = refundAccount || user?.refundAccount;
    const currentRefundRealName = refundRealName || user?.refundRealName;

    const isPro =
      user?.role === "ADMIN" ||
      (Boolean(user?.isPro) && (!user?.proExpireAt || user.proExpireAt > now)) ||
      user?.subscriptionStatus === "ACTIVE";

    const defaultPlatformFee = computeBasePlatformFee(
      event.estimatedSpend,
      runtimeSettings.serviceFeeRate
    );

    if (event.priceAmount > 0 || defaultPlatformFee > 0) {
      if (!currentPhone || !/^1[3-9]\d{9}$/.test(currentPhone)) {
        return NextResponse.json(
          { error: "请填写有效的 11 位联系手机号，方便活动成桌提醒与现场联络。" },
          { status: 400 }
        );
      }
    }

    if (event.priceAmount > 0) {
      if (!currentRefundMethod || !currentRefundAccount || !currentRefundRealName) {
        return NextResponse.json(
          { error: "为保障您的履约保证金可退回，请提供完整的退款微信/支付宝账户及实名姓名。" },
          { status: 400 }
        );
      }
      if (currentRefundMethod !== "WECHAT" && currentRefundMethod !== "ALIPAY") {
        return NextResponse.json(
          { error: "无效的退款渠道，仅支持微信（WECHAT）或支付宝（ALIPAY）。" },
          { status: 400 }
        );
      }
    }

    const orderCode = await generateUniqueOrderCode();

    const [order, attendance] = await db.$transaction(async (tx) => {
      // 1. Lock Event row to serialize capacity & reservation checks
      await tx.$queryRaw`SELECT id FROM "Event" WHERE id = ${eventId} FOR UPDATE`;

      const confirmedCount = await tx.eventAttendance.count({
        where: { eventId, status: "CONFIRMED" },
      });
      if (confirmedCount >= event.maxAttendees) {
        throw new ReserveBusinessError("活动人数已满，无法申请付款通道", 400);
      }

      // 2. Release any existing PENDING order for this (userId, eventId) FIRST
      //    so retrying with the same coupon works cleanly instead of deadlocking.
      const existingPendingOrders = await tx.reservationOrder.findMany({
        where: { userId, eventId, status: "PENDING" },
        select: { id: true, couponCode: true },
      });

      for (const prev of existingPendingOrders) {
        if (prev.couponCode) {
          await tx.freeCoupon.updateMany({
            where: {
              code: prev.couponCode,
              usedForEventId: eventId,
            },
            data: {
              isUsed: false,
              usedAt: null,
              usedForEventId: null,
            },
          });
        }
        await tx.reservationOrder.delete({ where: { id: prev.id } });
      }

      // 3. Validate and atomically claim any coupon or invite code
      let platformFee = defaultPlatformFee;
      let appliedCouponCode: string | null = null;

      if (isPro) {
        platformFee = 0;
      } else if (couponCode) {
        if (SYSTEM_PROMO_CODES.includes(couponCode)) {
          const priorPromoUse = await tx.reservationOrder.findFirst({
            where: {
              userId,
              couponCode: { in: SYSTEM_PROMO_CODES },
              status: { not: "CANCELLED" },
            },
            select: { id: true },
          });
          if (priorPromoUse) {
            throw new ReserveBusinessError("该优惠码每人仅可使用一次，您已使用过", 400);
          }
          platformFee = 0;
          appliedCouponCode = couponCode;
        } else {
          const coupon = await tx.freeCoupon.findUnique({
            where: { code: couponCode },
          });

          if (coupon) {
            if (coupon.userId !== userId) {
              throw new ReserveBusinessError("此优惠券不属于您", 400);
            }
            if (coupon.isUsed) {
              throw new ReserveBusinessError("此优惠券已被使用", 400);
            }
            if (coupon.expiresAt < now) {
              throw new ReserveBusinessError("此优惠券已过期", 400);
            }

            const claimed = await tx.freeCoupon.updateMany({
              where: {
                id: coupon.id,
                userId,
                isUsed: false,
                expiresAt: { gt: now },
              },
              data: {
                isUsed: true,
                usedAt: now,
                usedForEventId: eventId,
              },
            });

            if (claimed.count !== 1) {
              throw new ReserveBusinessError("此优惠券已被使用", 400);
            }

            platformFee = 0;
            appliedCouponCode = couponCode;
          } else {
            const invite = await tx.inviteCode.findUnique({
              where: { code: couponCode },
            });
            if (!invite) {
              throw new ReserveBusinessError("优惠券码或邀请码不存在，请检查后重试", 400);
            }
            if (!invite.isActive) {
              throw new ReserveBusinessError("该邀请码已失效", 400);
            }
            if (invite.ownerId === userId) {
              throw new ReserveBusinessError("不能使用自己的邀请码", 400);
            }
            const existingUsage = await tx.inviteCodeUsage.findUnique({
              where: { newUserId: userId },
              select: { id: true },
            });
            if (existingUsage) {
              throw new ReserveBusinessError("您已使用过邀请码，无法重复使用邀请码", 400);
            }
            platformFee = 0;
            appliedCouponCode = couponCode;
          }
        }
      }

      // 4. Update User phone & refund info if provided
      if (phone && phone !== user?.phone) {
        const phoneOwner = await tx.user.findUnique({
          where: { phone },
          select: { id: true },
        });
        if (phoneOwner && phoneOwner.id !== userId) {
          throw new ReserveBusinessError(
            "该手机号已绑定其他账号，请直接使用该手机号登录报名或更换手机号",
            409
          );
        }
      }

      if ((phone && phone !== user?.phone) || refundMethod || refundAccount || refundRealName) {
        await tx.user.update({
          where: { id: userId },
          data: {
            ...(phone && phone !== user?.phone ? { phone } : {}),
            ...(refundMethod && { refundMethod }),
            ...(refundAccount && { refundAccount }),
            ...(refundRealName && { refundRealName }),
          },
        });
      }

      const depositFee = event.priceAmount;
      const totalAmount = platformFee + depositFee;
      const isZeroPay = totalAmount <= 0;

      // 5. Create the reservation order (auto-confirm if ¥0 after coupon/Pro)
      const newOrder = await tx.reservationOrder.create({
        data: {
          userId,
          eventId,
          orderCode,
          amount: totalAmount,
          platformFee,
          depositFee,
          couponCode: appliedCouponCode,
          status: isZeroPay ? "CONFIRMED" : "PENDING",
        },
      });

      // 6. Upsert the event attendance
      const newAttendance = await tx.eventAttendance.upsert({
        where: {
          eventId_userId: { eventId, userId },
        },
        create: {
          eventId,
          userId,
          status: isZeroPay ? "CONFIRMED" : "PENDING",
        },
        update: {
          status: isZeroPay ? "CONFIRMED" : "PENDING",
        },
      });

      return [newOrder, newAttendance];
    });

    revalidatePath(`/events/${eventId}`);
    revalidatePath("/events");

    // Fire-and-forget Feishu ops notification so operator knows immediately when an order is created
    const maskedPhone =
      currentPhone && currentPhone.length === 11
        ? `${currentPhone.slice(0, 3)}****${currentPhone.slice(7)}`
        : currentPhone || user?.email || "未留联系方式";
    void sendOpsNotification(
      order.status === "CONFIRMED"
        ? `新报名已自动确认 · ${order.orderCode}（¥0）`
        : `新待收款订单 · ${order.orderCode}（¥${order.amount}）`,
      [
        `• 活动：[${event.city}] ${event.title}`,
        `• 用户：${user?.name || "新用户"}（${maskedPhone}）`,
        `• 明细：报名服务费 ¥${order.platformFee} + 出席押金 ¥${order.depositFee} = 合计 ¥${order.amount}`,
        order.couponCode ? `• 抵扣码：${order.couponCode}` : null,
        `• 状态：${order.status === "CONFIRMED" ? "已抵扣至 ¥0 自动锁座" : "待用户扫码转账 & 管理员核对"}`,
        `• 后台核对：https://meal-meet.com/admin/orders`,
      ]
        .filter(Boolean)
        .join("\n")
    );

    return NextResponse.json({
      message:
        order.status === "CONFIRMED"
          ? "已使用优惠全额抵扣，报名成功并锁定席位！"
          : "预订订单创建成功，请扫码完成转账并备注订单码",
      order,
      attendance,
    });
  } catch (error) {
    console.error("Reserve error:", error);
    if (error instanceof ReserveBusinessError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    return NextResponse.json(
      { error: "创建预订失败，请稍后重试" },
      { status: 500 }
    );
  }
}
