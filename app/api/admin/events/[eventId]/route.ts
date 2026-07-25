import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/api-helpers";
import { NextRequest, NextResponse } from "next/server";

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ eventId: string }> }
) {
  try {
    const admin = await requireAdmin();
    if (admin.error) return admin.error;

    const { eventId } = await params;

    // Prisma onDelete: Cascade handles EventAttendance, Message, Rating.
    // Report and FreeCoupon use onDelete: SetNull (safe — they persist
    // without the event reference).
    await db.event.delete({ where: { id: eventId } });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Delete event error:", error);
    return NextResponse.json(
      { error: "删除活动失败" },
      { status: 500 }
    );
  }
}
