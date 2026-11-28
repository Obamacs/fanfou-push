import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { checkRateLimit, refundRateLimit } from "@/lib/rate-limit";
import { queueMagicLinkEmail } from "@/app/actions/email";
import { createHash } from "crypto";
import { nanoid } from "nanoid";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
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

function getSafeNextPath(rawNext: unknown): string | null {
  if (typeof rawNext !== "string") return null;
  const trimmed = rawNext.trim();
  if (!trimmed || !/^\/($|[^/\\])/.test(trimmed)) return null;
  return trimmed;
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const email =
      typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const requestedNext = getSafeNextPath(body.next);

    if (!email) {
      return NextResponse.json({ error: "邮箱为必填项" }, { status: 400 });
    }
    if (!EMAIL_REGEX.test(email)) {
      return NextResponse.json({ error: "邮箱格式无效" }, { status: 400 });
    }
    if (email.length > 254) {
      return NextResponse.json({ error: "邮箱长度过长" }, { status: 400 });
    }

    const ip = getClientIp(req);

    // Rate limit: 3 requests per email per 5 minutes + 10 requests per IP per 15 minutes
    const [emailLimit, ipLimit] = await Promise.all([
      checkRateLimit(`magiclink:email:${email}`, {
        maxRequests: 3,
        windowMs: 5 * 60 * 1000,
      }),
      checkRateLimit(`magiclink:ip:${ip}`, {
        maxRequests: 10,
        windowMs: 15 * 60 * 1000,
      }),
    ]);

    if (!emailLimit.allowed) {
      return NextResponse.json(
        { error: "请求过于频繁，请稍后再试" },
        { status: 429, headers: { "Retry-After": String(emailLimit.retryAfter || 60) } }
      );
    }

    if (!ipLimit.allowed) {
      return NextResponse.json(
        { error: "请求过于频繁，请稍后再试" },
        { status: 429, headers: { "Retry-After": String(ipLimit.retryAfter || 60) } }
      );
    }

    // Ensure user exists and is not banned
    let user = await db.user.findUnique({
      where: { email },
      select: { id: true, isOnboarded: true, isBanned: true, isActive: true },
    });

    if (user && (user.isBanned || !user.isActive)) {
      return NextResponse.json(
        { error: "账号已被封禁或停用" },
        { status: 403 }
      );
    }

    if (!user) {
      user = await db.user.create({
        data: { email, name: email.split("@")[0], role: "USER" },
        select: { id: true, isOnboarded: true, isBanned: true, isActive: true },
      });
    }

    const nextPath = user.isOnboarded ? (requestedNext || "/dashboard") : "/onboarding";
    const requestHost = new URL(req.url).hostname;
    const isLocalDevRequest =
      requestHost === "localhost" ||
      requestHost === "127.0.0.1" ||
      requestHost === "[::1]";

    // Dev direct login bypass (local-only, never expose tokens on hosted domains)
    if (process.env.NODE_ENV === "development" && isLocalDevRequest) {
      const devToken = nanoid(32);
      const expiresAt = new Date();
      expiresAt.setMinutes(expiresAt.getMinutes() + 15);

      await db.verificationToken.create({
        data: {
          identifier: email,
          token: hashToken(devToken),
          expires: expiresAt,
        },
      });

      const localBase = new URL(req.url).origin;
      const devLoginUrl = `${localBase}/auth/bridge?token=${devToken}&email=${encodeURIComponent(email)}&next=${encodeURIComponent(nextPath)}`;

      console.log("\n🔑 [Dev Mode Magic Link Generated] ----------------");
      console.log(`📧 User: ${email}`);
      console.log(`🔗 Direct Login Link: \x1b[36m${devLoginUrl}\x1b[0m`);
      console.log("---------------------------------------------------\n");

      return NextResponse.json({
        message: "【开发环境】免密登录链接已生成，请在终端控制台或下方查看并复制",
        email,
        devLoginUrl,
      });
    }

    // If Resend is configured, generate a local token and send email directly via Resend.
    if (process.env.RESEND_API_KEY) {
      try {
        const token = nanoid(32);
        const expiresAt = new Date();
        expiresAt.setMinutes(expiresAt.getMinutes() + 15);

        await db.verificationToken.create({
          data: {
            identifier: email,
            token: hashToken(token),
            expires: expiresAt,
          },
        });

        const base = process.env.NEXTAUTH_URL || new URL(req.url).origin;
        const magicLink = `${base.replace(/\/$/, "")}/auth/bridge?token=${token}&email=${encodeURIComponent(email)}&next=${encodeURIComponent(nextPath)}`;

        try {
          await queueMagicLinkEmail(email, magicLink);
        } catch (queueError) {
          console.error("Failed to queue magic link email:", queueError);
          await Promise.all([
            refundRateLimit(`magiclink:email:${email}`),
            refundRateLimit(`magiclink:ip:${ip}`),
          ]);
          return NextResponse.json(
            { error: "发送邮件失败，请稍后重试" },
            { status: 500 }
          );
        }

        return NextResponse.json({
          message: "验证链接已发送到你的邮箱，请检查邮件",
          email,
        });
      } catch (err) {
        console.error("Custom magic link error:", err);
        await Promise.all([
          refundRateLimit(`magiclink:email:${email}`),
          refundRateLimit(`magiclink:ip:${ip}`),
        ]);
        return NextResponse.json(
          { error: "发送邮件失败，请稍后重试" },
          { status: 500 }
        );
      }
    }

    console.error("RESEND_API_KEY is not configured in production environment.");
    return NextResponse.json(
      { error: "系统未配置邮件发送服务，请联系管理员" },
      { status: 500 }
    );
  } catch (error) {
    console.error("Magic link error:", error);
    return NextResponse.json(
      { error: "发生错误，请稍后重试" },
      { status: 500 }
    );
  }
}
