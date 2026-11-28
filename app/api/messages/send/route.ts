import { db } from "@/lib/db";
import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/api-helpers";
import { checkRateLimit } from "@/lib/rate-limit";

export async function POST(req: NextRequest) {
  try {
    const authResult = await requireAuth();
    if (authResult.error) return authResult.error;
    const senderId = authResult.userId;

    const ip =
      req.headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim() ||
      req.headers.get("cf-connecting-ip")?.trim() ||
      req.headers.get("x-real-ip")?.trim() ||
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      "unknown";
    const limitKey = `messages:send:${senderId}:${ip}`;
    const rateLimit = await checkRateLimit(limitKey, {
      maxRequests: 60,
      windowMs: 60 * 1000,
    });
    if (!rateLimit.allowed) {
      return NextResponse.json(
        { error: "发送消息过于频繁，请稍后再试。" },
        { status: 429, headers: { "Retry-After": String(rateLimit.retryAfter || 60) } }
      );
    }

    const { receiverId, content } = await req.json();

    if (typeof receiverId !== "string" || !receiverId || typeof content !== "string" || !content.trim()) {
      return NextResponse.json(
        { error: "接收者和消息内容不能为空" },
        { status: 400 }
      );
    }

    if (content.length > 2000) {
      return NextResponse.json(
        { error: "消息内容过长" },
        { status: 400 }
      );
    }

    if (receiverId === senderId) {
      return NextResponse.json(
        { error: "不能给自己发送消息" },
        { status: 400 }
      );
    }

    const [receiver, isBlocked, sharedEventsCount] = await Promise.all([
      db.user.findUnique({
        where: { id: receiverId },
        select: { id: true, isBanned: true, isActive: true },
      }),
      db.block.findFirst({
        where: {
          OR: [
            { blockerId: receiverId, blockedId: senderId },
            { blockerId: senderId, blockedId: receiverId },
          ],
        },
        select: { blockerId: true },
      }),
      db.event.count({
        where: {
          date: { lte: new Date() },
          AND: [
            { attendances: { some: { userId: senderId, status: "CONFIRMED" } } },
            { attendances: { some: { userId: receiverId, status: "CONFIRMED" } } },
          ],
        },
      }),
    ]);

    if (!receiver || receiver.isBanned || !receiver.isActive) {
      return NextResponse.json(
        { error: "接收者不存在" },
        { status: 404 }
      );
    }

    if (isBlocked) {
      return NextResponse.json(
        { error: "无法发送消息" },
        { status: 403 }
      );
    }

    if (sharedEventsCount === 0) {
      return NextResponse.json(
        { error: "破冰从见面开始！私聊将在你们共同参加的聚餐开始后解锁。" },
        { status: 403 }
      );
    }

    const message = await db.directMessage.create({
      data: {
        senderId,
        receiverId,
        content: content.trim(),
      },
      include: {
        sender: {
          select: { id: true, name: true, avatarUrl: true },
        },
      },
    });

    return NextResponse.json({ message }, { status: 201 });
  } catch (error) {
    console.error("Message send error:", error);
    return NextResponse.json(
      { error: "发送消息失败" },
      { status: 500 }
    );
  }
}
