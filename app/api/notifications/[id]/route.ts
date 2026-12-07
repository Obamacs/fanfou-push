import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/api-helpers";
import { db } from "@/lib/db";

export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authResult = await requireAuth();
    if (authResult.error) return authResult.error;

    const { id } = await params;
    const { isRead } = await req.json();

    if (typeof isRead !== "boolean") {
      return NextResponse.json(
        { error: "isRead 必须是布尔值" },
        { status: 400 }
      );
    }

    // 确保用户只能更新自己的通知
    const notification = await db.notification.findUnique({
      where: { id },
    });

    if (!notification) {
      return NextResponse.json(
        { error: "通知不存在" },
        { status: 404 }
      );
    }

    if (notification.userId !== authResult.userId) {
      return NextResponse.json(
        { error: "无权限修改此通知" },
        { status: 403 }
      );
    }

    const updated = await db.notification.update({
      where: { id },
      data: { isRead },
    });

    return NextResponse.json({ notification: updated });
  } catch (error) {
    console.error("Notification update error:", error);
    return NextResponse.json(
      { error: "更新通知失败" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authResult = await requireAuth();
    if (authResult.error) return authResult.error;

    const { id } = await params;

    // 确保用户只能删除自己的通知
    const notification = await db.notification.findUnique({
      where: { id },
    });

    if (!notification) {
      return NextResponse.json(
        { error: "通知不存在" },
        { status: 404 }
      );
    }

    if (notification.userId !== authResult.userId) {
      return NextResponse.json(
        { error: "无权限删除此通知" },
        { status: 403 }
      );
    }

    await db.notification.delete({
      where: { id },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Notification delete error:", error);
    return NextResponse.json(
      { error: "删除通知失败" },
      { status: 500 }
    );
  }
}
