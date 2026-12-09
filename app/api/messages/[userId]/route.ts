import { requireAuth } from "@/lib/api-helpers";
import { db } from "@/lib/db";
import { NextRequest, NextResponse } from "next/server";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ userId: string }> }
) {
  try {
    const authResult = await requireAuth();
    if (authResult.error) return authResult.error;
    const currentUserId = authResult.userId;

    const { userId } = await params;
    const afterParam = req.nextUrl.searchParams.get("after");
    const afterDate = afterParam ? new Date(afterParam) : null;
    const hasValidAfter = Boolean(afterDate && !Number.isNaN(afterDate.getTime()));

    const [otherUser, sharedEventsCount, blocked, rawMessages] = await Promise.all([
      db.user.findUnique({
        where: { id: userId },
        select: { id: true, name: true, avatarUrl: true, isBanned: true, isActive: true },
      }),
      db.event.count({
        where: {
          date: { lte: new Date() },
          AND: [
            { attendances: { some: { userId: currentUserId, status: "CONFIRMED" } } },
            { attendances: { some: { userId, status: "CONFIRMED" } } },
          ],
        },
      }),
      db.block.findFirst({
        where: {
          OR: [
            { blockerId: currentUserId, blockedId: userId },
            { blockerId: userId, blockedId: currentUserId },
          ],
        },
        select: { blockerId: true },
      }),
      db.directMessage.findMany({
        where: {
          OR: [
            { senderId: currentUserId, receiverId: userId },
            { senderId: userId, receiverId: currentUserId },
          ],
          ...(hasValidAfter && afterDate ? { createdAt: { gt: afterDate } } : {}),
        },
        include: {
          sender: {
            select: { id: true, name: true, avatarUrl: true },
          },
        },
        orderBy: { createdAt: hasValidAfter ? "asc" : "desc" },
        take: 50,
      }),
    ]);

    if (!otherUser) {
      return NextResponse.json({ error: "用户不存在" }, { status: 404 });
    }

    if (otherUser.isBanned || !otherUser.isActive) {
      return NextResponse.json({ error: "该用户当前无法接收消息" }, { status: 404 });
    }

    if (blocked) {
      return NextResponse.json({ error: "无法查看与该用户的消息" }, { status: 403 });
    }

    if (sharedEventsCount === 0) {
      return NextResponse.json(
        { error: "破冰从见面开始！聊天将在你们共同参加的聚餐开始后解锁。" },
        { status: 403 }
      );
    }

    const messages = hasValidAfter ? rawMessages : [...rawMessages].reverse();

    const hasUnreadFromPartner = messages.some(
      (m) => m.senderId === userId && !m.isRead
    );

    if (hasUnreadFromPartner) {
      await db.directMessage.updateMany({
        where: {
          senderId: userId,
          receiverId: currentUserId,
          isRead: false,
        },
        data: { isRead: true },
      });
    }

    return NextResponse.json({
      otherUser,
      messages,
      incremental: hasValidAfter,
    });
  } catch (error) {
    console.error("Messages fetch error:", error);
    return NextResponse.json(
      { error: "获取消息失败" },
      { status: 500 }
    );
  }
}
