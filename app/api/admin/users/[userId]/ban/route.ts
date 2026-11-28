import { db } from "@/lib/db";
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin, handleError } from "@/lib/api-helpers";
import { logAdminAction } from "@/lib/admin-audit";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ userId: string }> }
) {
  const auth = await requireAdmin();
  if (auth.error) return auth.error;

  try {
    const { userId } = await params;
    const { isBanned } = await req.json();
    const strictIsBanned = isBanned === true || isBanned === "true";

    if (userId === auth.userId) {
      return NextResponse.json({ error: "不能封禁当前登录管理员账号" }, { status: 400 });
    }

    const target = await db.user.findUnique({
      where: { id: userId },
      select: { id: true, role: true },
    });

    if (!target) {
      return NextResponse.json({ error: "用户不存在" }, { status: 404 });
    }

    if (target.role === "ADMIN") {
      return NextResponse.json({ error: "不能直接封禁管理员账号" }, { status: 403 });
    }

    const user = await db.user.update({
      where: { id: userId },
      data: { isBanned: strictIsBanned },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        isBanned: true,
        isActive: true,
      },
    });

    await logAdminAction({
      adminId: auth.userId,
      action: strictIsBanned ? "USER_BAN" : "USER_UNBAN",
      targetType: "User",
      targetId: userId,
      payload: { isBanned: strictIsBanned },
    });

    return NextResponse.json({ user });
  } catch (error) {
    return handleError(error, "禁用用户失败");
  }
}
