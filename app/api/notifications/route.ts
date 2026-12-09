import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/api-helpers";
import { db } from "@/lib/db";

export async function GET(req: NextRequest) {
  try {
    const authResult = await requireAuth();
    if (authResult.error) return authResult.error;

    const { searchParams } = new URL(req.url);
    const page = parseInt(searchParams.get("page") || "1", 10);
    const limit = Math.min(parseInt(searchParams.get("limit") || "20", 10), 100);
    const unreadOnly = searchParams.get("unreadOnly") === "true";
    const skip = (page - 1) * limit;

    const userId = authResult.userId;

    const [notifications, total, unreadCount] = await Promise.all([
      db.notification.findMany({
        where: {
          userId,
          ...(unreadOnly ? { isRead: false } : {}),
        },
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
      db.notification.count({
        where: {
          userId,
          ...(unreadOnly ? { isRead: false } : {}),
        },
      }),
      db.notification.count({
        where: { userId, isRead: false },
      }),
    ]);

    return NextResponse.json({
      notifications,
      unreadCount,
      total,
      page,
      limit,
      hasMore: skip + limit < total,
    });
  } catch (error) {
    console.error("Notifications fetch error:", error);
    return NextResponse.json(
      { error: "获取通知失败" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const authResult = await requireAuth();
    if (authResult.error) return authResult.error;

    const { type, title, content, link, dataJson } = await req.json();

    if (!type || !title || !content) {
      return NextResponse.json(
        { error: "type, title, content 为必填项" },
        { status: 400 }
      );
    }

    const notification = await db.notification.create({
      data: {
        userId: authResult.userId,
        type,
        title,
        content,
        link: link || null,
        dataJson: dataJson || null,
      },
    });

    return NextResponse.json({ notification }, { status: 201 });
  } catch (error) {
    console.error("Notification create error:", error);
    return NextResponse.json(
      { error: "创建通知失败" },
      { status: 500 }
    );
  }
}
