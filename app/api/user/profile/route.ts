import { db } from "@/lib/db";
import { NextResponse, NextRequest } from "next/server";
import { requireAuth, handleError } from "@/lib/api-helpers";
import { GENDER_OPTIONS } from "@/lib/onboarding-constants";

function isSafeImageUrl(url: string): boolean {
  return (
    url.startsWith("https://") ||
    url.startsWith("/api/supabase/") ||
    url.startsWith("/")
  );
}

const PROFILE_SELECT = {
  id: true,
  email: true,
  phone: true,
  name: true,
  isOnboarded: true,
  role: true,
  isPro: true,
  proExpireAt: true,
  subscriptionStatus: true,
  avatarUrl: true,
  bio: true,
  age: true,
  gender: true,
  city: true,
  refundMethod: true,
  refundAccount: true,
  refundRealName: true,
} as const;

export async function GET() {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  try {
    const user = await db.user.findUnique({
      where: { id: auth.userId },
      select: PROFILE_SELECT,
    });

    if (!user) {
      return NextResponse.json({ error: "用户不存在" }, { status: 404 });
    }

    return NextResponse.json({ user });
  } catch (error) {
    return handleError(error, "获取用户信息失败");
  }
}

export async function PATCH(req: NextRequest) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  try {
    const body = await req.json();
    const { name, bio, age, gender, city, avatarUrl, refundMethod, refundAccount, refundRealName } = body;

    if (name !== undefined) {
      if (typeof name !== "string" || name.trim().length === 0 || name.trim().length > 50) {
        return NextResponse.json({ error: "名字长度必须在 1 到 50 字之间" }, { status: 400 });
      }
    }
    if (bio !== undefined && bio !== null) {
      if (typeof bio !== "string" || bio.length > 500) {
        return NextResponse.json({ error: "个人简介过长" }, { status: 400 });
      }
    }
    let parsedAge: number | null | undefined = undefined;
    if (age !== undefined) {
      if (age === null || age === "") {
        parsedAge = null;
      } else {
        const n = typeof age === "number" ? age : Number.parseInt(String(age), 10);
        if (!Number.isInteger(n) || n < 18 || n > 100) {
          return NextResponse.json({ error: "年龄必须在 18 到 100 之间" }, { status: 400 });
        }
        parsedAge = n;
      }
    }
    if (gender !== undefined && gender !== null && gender !== "") {
      if (!GENDER_OPTIONS.includes(gender)) {
        return NextResponse.json({ error: "性别参数无效" }, { status: 400 });
      }
    }
    if (city !== undefined && city !== null) {
      if (typeof city !== "string" || city.trim().length > 50) {
        return NextResponse.json({ error: "城市名称格式无效" }, { status: 400 });
      }
    }
    if (avatarUrl !== undefined && avatarUrl !== null && avatarUrl !== "") {
      if (typeof avatarUrl !== "string" || avatarUrl.length > 1000 || !isSafeImageUrl(avatarUrl)) {
        return NextResponse.json({ error: "头像地址格式无效" }, { status: 400 });
      }
    }

    if (refundMethod !== undefined && refundMethod !== null && refundMethod !== "") {
      if (refundMethod !== "WECHAT" && refundMethod !== "ALIPAY") {
        return NextResponse.json({ error: "退款方式无效（仅支持 WECHAT 或 ALIPAY）" }, { status: 400 });
      }
    }
    if (refundAccount !== undefined && refundAccount !== null && refundAccount !== "") {
      if (typeof refundAccount !== "string" || refundAccount.length > 500) {
        return NextResponse.json({ error: "退款账号或收款码链接格式不合法" }, { status: 400 });
      }
    }
    if (refundRealName !== undefined && refundRealName !== null && refundRealName !== "") {
      if (typeof refundRealName !== "string" || refundRealName.length > 50) {
        return NextResponse.json({ error: "退款实名格式不合法" }, { status: 400 });
      }
    }

    const user = await db.user.update({
      where: { id: auth.userId },
      data: {
        ...(name !== undefined && { name: name.trim() }),
        ...(bio !== undefined && { bio }),
        ...(parsedAge !== undefined && { age: parsedAge }),
        ...(gender !== undefined && { gender: gender || null }),
        ...(city !== undefined && { city: city ? city.trim() : null }),
        ...(avatarUrl !== undefined && { avatarUrl: avatarUrl || null }),
        ...(refundMethod !== undefined && { refundMethod: refundMethod || null }),
        ...(refundAccount !== undefined && { refundAccount: refundAccount?.trim() ? refundAccount.trim() : null }),
        ...(refundRealName !== undefined && { refundRealName: refundRealName?.trim() ? refundRealName.trim() : null }),
      },
      select: PROFILE_SELECT,
    });

    return NextResponse.json({ user });
  } catch (error) {
    return handleError(error, "更新用户信息失败");
  }
}
