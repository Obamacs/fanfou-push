import { db } from "@/lib/db";
import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/api-helpers";
import { checkRateLimit } from "@/lib/rate-limit";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const [{ id: eventId }, authResult] = await Promise.all([params, requireAuth()]);
    if (authResult.error) return authResult.error;
    const userId = authResult.userId;

    const rateLimit = await checkRateLimit(`events:connect:${userId}`, {
      maxRequests: 30,
      windowMs: 60 * 1000,
    });
    if (!rateLimit.allowed) {
      return NextResponse.json(
        { error: "操作过于频繁，请稍后再试" },
        { status: 429, headers: { "Retry-After": String(rateLimit.retryAfter || 60) } }
      );
    }

    const { targetUserId, action } = await req.json();

    if (!targetUserId || !["YES", "NO"].includes(action)) {
      return NextResponse.json({ error: "参数无效" }, { status: 400 });
    }

    if (userId === targetUserId) {
      return NextResponse.json({ error: "不能对自己进行操作" }, { status: 400 });
    }

    const [event, raterAttendance, targetAttendance, blockExists] = await Promise.all([
      db.event.findUnique({
        where: { id: eventId },
        select: { date: true, status: true },
      }),
      db.eventAttendance.findUnique({
        where: { eventId_userId: { eventId, userId } },
        select: { status: true },
      }),
      db.eventAttendance.findUnique({
        where: { eventId_userId: { eventId, userId: targetUserId } },
        select: { status: true },
      }),
      db.block.findFirst({
        where: {
          OR: [
            { blockerId: userId, blockedId: targetUserId },
            { blockerId: targetUserId, blockedId: userId },
          ],
        },
        select: { blockerId: true },
      }),
    ]);

    if (!event) {
      return NextResponse.json({ error: "活动不存在" }, { status: 404 });
    }

    if (event.status === "CANCELLED" || event.date > new Date()) {
      return NextResponse.json({ error: "活动开始后才可互相评价" }, { status: 400 });
    }

    if (
      raterAttendance?.status !== "CONFIRMED" ||
      targetAttendance?.status !== "CONFIRMED"
    ) {
      return NextResponse.json({ error: "只能对同场活动的参与者进行操作" }, { status: 403 });
    }

    if (blockExists) {
      return NextResponse.json({ error: "无法对该用户进行操作" }, { status: 403 });
    }

    const score = action === "YES" ? 1 : 0;

    await db.rating.upsert({
      where: {
        eventId_raterId_ratedUserId: {
          eventId,
          raterId: userId,
          ratedUserId: targetUserId,
        },
      },
      update: { score },
      create: {
        eventId,
        raterId: userId,
        ratedUserId: targetUserId,
        score,
      },
    });

    let matched = false;
    if (score === 1) {
      const mutualRating = await db.rating.findFirst({
        where: {
          raterId: targetUserId,
          ratedUserId: userId,
          score: 1,
        },
        select: { id: true },
      });

      if (mutualRating) {
        matched = true;

        const existingMsg = await db.directMessage.findFirst({
          where: {
            OR: [
              { senderId: userId, receiverId: targetUserId },
              { senderId: targetUserId, receiverId: userId },
            ],
            content: { contains: "互相心动" },
          },
          select: { id: true },
        });

        if (!existingMsg) {
          const message = await db.directMessage.create({
            data: {
              senderId: userId,
              receiverId: targetUserId,
              content: "✨ 恭喜！我们在刚才的活动中互相心动了，来打个招呼吧！",
            },
          });

          try {
            await db.notification.create({
              data: {
                userId: targetUserId,
                type: "NEW_MESSAGE",
                title: "你收到一条新的饭局消息",
                content: "你和一位同桌朋友互相心动了，点开查看消息。",
                link: `/messages/${userId}`,
                dataJson: { senderId: userId, messageId: message.id },
              },
            });
          } catch (error) {
            console.error("Failed to create notification for mutual connect message", message.id, error);
          }
        }
      }
    }

    return NextResponse.json({ success: true, matched });
  } catch (error) {
    console.error("Mutual connect error:", error);
    return NextResponse.json({ error: "系统错误，请重试" }, { status: 500 });
  }
}
