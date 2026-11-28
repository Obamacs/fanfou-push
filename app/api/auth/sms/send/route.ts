import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { db } from "@/lib/db";
import { checkRateLimit, refundRateLimit } from "@/lib/rate-limit";
import { sendAlert } from "@/lib/alert";
import {
  isAliyunSmsConfigured,
  isValidChinaPhone,
  normalizePhone,
  sendSmsVerifyCode,
} from "@/lib/aliyun-sms";

function hashCode(code: string): string {
  return crypto.createHash("sha256").update(code).digest("hex");
}

function getClientIp(req: NextRequest): string {
  return (
    req.headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("cf-connecting-ip")?.trim() ||
    req.headers.get("x-real-ip")?.trim() ||
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "unknown"
  );
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const phone = normalizePhone(body.phone);

    if (!phone) {
      return NextResponse.json({ error: "请输入手机号码" }, { status: 400 });
    }

    if (!isValidChinaPhone(phone)) {
      return NextResponse.json(
        { error: "请输入有效的 11 位中国大陆手机号码" },
        { status: 400 }
      );
    }

    const existingUser = await db.user.findUnique({
      where: { phone },
      select: { id: true, isBanned: true, isActive: true },
    });

    if (existingUser && (existingUser.isBanned || !existingUser.isActive)) {
      return NextResponse.json(
        { error: "该账号已被封禁或停用" },
        { status: 403 }
      );
    }

    const ip = getClientIp(req);
    const cooldownKey = `sms:cooldown:${phone}`;
    const dailyKey = `sms:daily:${phone}`;
    const ipKey = `sms:ip:${ip}`;

    const cooldownLimit = await checkRateLimit(cooldownKey, {
      maxRequests: 1,
      windowMs: 60 * 1000,
    });
    if (!cooldownLimit.allowed) {
      return NextResponse.json(
        {
          error: `发送过于频繁，请 ${cooldownLimit.retryAfter || 60} 秒后再试`,
          retryAfter: cooldownLimit.retryAfter || 60,
        },
        {
          status: 429,
          headers: { "Retry-After": String(cooldownLimit.retryAfter || 60) },
        }
      );
    }

    const dailyLimit = await checkRateLimit(dailyKey, {
      maxRequests: 5,
      windowMs: 24 * 60 * 60 * 1000,
    });
    if (!dailyLimit.allowed) {
      await refundRateLimit(cooldownKey);
      return NextResponse.json(
        { error: "今日该手机号获取验证码次数已达上限，请明天再试" },
        { status: 429 }
      );
    }

    const ipLimit = await checkRateLimit(ipKey, {
      maxRequests: 10,
      windowMs: 60 * 60 * 1000,
    });
    if (!ipLimit.allowed) {
      await Promise.all([
        refundRateLimit(cooldownKey),
        refundRateLimit(dailyKey),
      ]);
      return NextResponse.json(
        { error: "请求过于频繁，请稍后再试" },
        {
          status: 429,
          headers: { "Retry-After": String(ipLimit.retryAfter || 60) },
        }
      );
    }

    if (isAliyunSmsConfigured()) {
      try {
        const result = await sendSmsVerifyCode(phone);
        if (!result.ok) {
          await Promise.all([
            refundRateLimit(cooldownKey),
            refundRateLimit(dailyKey),
            refundRateLimit(ipKey),
          ]);
          console.error("[SMS] Aliyun SendSmsVerifyCode failed:", result);

          if (
            result.code === "FREQUENCY_FAIL" ||
            result.code === "isv.BUSINESS_LIMIT_CONTROL"
          ) {
            return NextResponse.json(
              { error: "发送过于频繁，请稍后再试" },
              { status: 429 }
            );
          }

          await sendAlert(
            "阿里云短信验证码发送失败",
            `${result.code || "UNKNOWN"}: ${result.message || "未知错误"}`,
            { phoneSuffix: phone.slice(-4), requestId: result.requestId }
          );

          return NextResponse.json(
            { error: "验证码发送失败，请稍后重试" },
            { status: 502 }
          );
        }

        return NextResponse.json({
          message: "验证码已发送，5 分钟内有效",
          retryAfter: 60,
          isExistingUser: Boolean(existingUser),
        });
      } catch (err) {
        await Promise.all([
          refundRateLimit(cooldownKey),
          refundRateLimit(dailyKey),
          refundRateLimit(ipKey),
        ]);
        const msg = err instanceof Error ? err.message : String(err);
        console.error("[SMS] Aliyun SendSmsVerifyCode exception:", err);
        await sendAlert("阿里云短信验证码接口异常", msg, {
          phoneSuffix: phone.slice(-4),
        });
        return NextResponse.json(
          { error: "短信服务暂时不可用，请稍后重试" },
          { status: 502 }
        );
      }
    }

    // Local development fallback when Aliyun credentials are not yet configured
    const requestHost = new URL(req.url).hostname;
    const isLocalDevRequest =
      requestHost === "localhost" ||
      requestHost === "127.0.0.1" ||
      requestHost === "[::1]";

    if (process.env.NODE_ENV === "development" && isLocalDevRequest) {
      const devCode = String(crypto.randomInt(100000, 1000000));
      const expiresAt = new Date(Date.now() + 5 * 60 * 1000);
      const identifier = `sms:${phone}`;

      await db.verificationToken.deleteMany({ where: { identifier } });
      await db.verificationToken.create({
        data: {
          identifier,
          token: hashCode(devCode),
          expires: expiresAt,
        },
      });

      console.log(`[SMS DEV] Phone: ${phone}, VerifyCode: ${devCode}`);

      return NextResponse.json({
        message: "【开发环境】未配置阿里云短信密钥，已生成本地测试验证码",
        devCode,
        retryAfter: 60,
        isExistingUser: Boolean(existingUser),
      });
    }

    await Promise.all([
      refundRateLimit(cooldownKey),
      refundRateLimit(dailyKey),
      refundRateLimit(ipKey),
    ]);
    console.error("[SMS] Aliyun SMS credentials are not configured in production.");
    return NextResponse.json(
      { error: "系统未配置短信认证服务，请联系管理员" },
      { status: 500 }
    );
  } catch (error) {
    console.error("[SMS] Send error:", error);
    return NextResponse.json(
      { error: "发送验证码失败，请稍后重试" },
      { status: 500 }
    );
  }
}
