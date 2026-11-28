import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/api-helpers";
import { CouponRedemptionError, redeemCouponForEvent } from "@/lib/coupon";
import { checkRateLimit } from "@/lib/rate-limit";

export async function POST(req: NextRequest) {
  try {
    const authResult = await requireAuth();
    if (authResult.error) return authResult.error;
    const userId = authResult.userId;

    const ip =
      req.headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim() ||
      req.headers.get("cf-connecting-ip")?.trim() ||
      req.headers.get("x-real-ip")?.trim() ||
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      "unknown";
    const limitKey = `coupons:use:${userId}:${ip}`;
    const rateLimit = await checkRateLimit(limitKey, {
      maxRequests: 5,
      windowMs: 60 * 1000,
    });
    if (!rateLimit.allowed) {
      return NextResponse.json(
        { error: "兑换优惠券请求过于频繁，请稍后再试。" },
        { status: 429, headers: { "Retry-After": String(rateLimit.retryAfter || 60) } }
      );
    }

    const body = await req.json();
    const couponCode = typeof body?.couponCode === "string" ? body.couponCode.trim() : "";
    const eventId = typeof body?.eventId === "string" ? body.eventId.trim() : "";

    if (!couponCode || !eventId) {
      return NextResponse.json(
        { error: "缺少券码或活动ID" },
        { status: 400 }
      );
    }

    const { coupon, attendance } = await redeemCouponForEvent(
      userId,
      couponCode.toUpperCase(),
      eventId
    );

    return NextResponse.json({
      success: true,
      message: "已成功使用券报名活动",
      coupon,
      attendance,
    });
  } catch (error) {
    console.error("Use coupon error:", error);
    if (error instanceof CouponRedemptionError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    return NextResponse.json({ error: "使用券失败" }, { status: 500 });
  }
}
