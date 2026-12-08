import { timingSafeEqual } from "crypto";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { NextResponse } from "next/server";

function safeTokenEquals(actual: string, expected: string): boolean {
  const actualBuf = Buffer.from(actual);
  const expectedBuf = Buffer.from(expected);
  if (actualBuf.length !== expectedBuf.length) {
    return false;
  }
  return timingSafeEqual(actualBuf, expectedBuf);
}

async function resolveOpsAdminUserId(): Promise<string | null> {
  const configuredEmail = process.env.OPS_ADMIN_EMAIL?.trim().toLowerCase();
  if (configuredEmail) {
    const specificAdmin = await db.user.findFirst({
      where: {
        email: configuredEmail,
        role: "ADMIN",
        isActive: true,
        isBanned: false,
      },
      select: { id: true },
    });
    if (specificAdmin) return specificAdmin.id;
  }

  const fallbackAdmin = await db.user.findFirst({
    where: {
      role: "ADMIN",
      isActive: true,
      isBanned: false,
    },
    orderBy: { createdAt: "asc" },
    select: { id: true },
  });
  return fallbackAdmin?.id ?? null;
}

export async function requireAuth() {
  const session = await auth();
  if (!session?.user?.id) {
    return { error: NextResponse.json({ error: "未授权" }, { status: 401 }) };
  }
  const user = await db.user.findUnique({
    where: { id: session.user.id },
    select: { id: true, isBanned: true, isActive: true },
  });
  if (!user || user.isBanned || !user.isActive) {
    return { error: NextResponse.json({ error: "账号已被封禁或停用" }, { status: 403 }) };
  }
  return { userId: user.id };
}

export async function requireAdmin() {
  const session = await auth();
  if (!session?.user?.id) {
    return { error: NextResponse.json({ error: "未授权" }, { status: 401 }) };
  }
  // Re-verify role and ban status from database to prevent stale JWT claims
  const user = await db.user.findUnique({
    where: { id: session.user.id },
    select: { role: true, isBanned: true, isActive: true },
  });
  if (!user || user.role !== "ADMIN" || user.isBanned || !user.isActive) {
    return { error: NextResponse.json({ error: "未授权" }, { status: 403 }) };
  }
  return { userId: session.user.id };
}

export async function requireAdminOrOpsKey(
  req: Request,
  options?: { allowCronSecret?: boolean }
): Promise<
  | { userId: string; isOpsKey: boolean; actor: "ops-api" | "cron" | "admin-web"; error?: never }
  | { error: NextResponse; userId?: never; isOpsKey?: never; actor?: never }
> {
  const authHeader = req.headers.get("authorization") || "";
  const opsKey = process.env.OPS_API_KEY?.trim();
  const cronSecret = options?.allowCronSecret ? process.env.CRON_SECRET?.trim() : undefined;

  let matchedActor: "ops-api" | "cron" | null = null;
  if (opsKey && safeTokenEquals(authHeader, `Bearer ${opsKey}`)) {
    matchedActor = "ops-api";
  } else if (cronSecret && safeTokenEquals(authHeader, `Bearer ${cronSecret}`)) {
    matchedActor = "cron";
  }

  if (matchedActor) {
    const adminUserId = await resolveOpsAdminUserId();
    if (!adminUserId) {
      return {
        error: NextResponse.json(
          { error: "系统未找到可用的管理员账号，无法执行运营操作" },
          { status: 500 }
        ),
      };
    }
    return { userId: adminUserId, isOpsKey: true, actor: matchedActor };
  }

  const adminAuth = await requireAdmin();
  if (adminAuth.error) {
    return { error: adminAuth.error };
  }
  return { userId: adminAuth.userId, isOpsKey: false, actor: "admin-web" };
}

export function handleError(error: unknown, message: string = "操作失败") {
  console.error(message, error);
  return NextResponse.json({ error: message }, { status: 500 });
}
