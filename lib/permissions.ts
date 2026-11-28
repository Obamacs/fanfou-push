import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import type { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";

export type Permission =
  | "CREATE_EVENT"
  | "EDIT_EVENT"
  | "DELETE_EVENT"
  | "VIEW_ADMIN_PANEL"
  | "MANAGE_USERS"
  | "MANAGE_REPORTS"
  | "MANAGE_COUPONS"
  | "VIEW_ANALYTICS";

export type ResourceType = "event" | "message" | "coupon" | "report" | "user";

export interface AuthContext {
  userId: string;
  email: string;
  role: "USER" | "ADMIN";
  canCreateEvents: boolean;
}

/**
 * Validate user authentication and return auth context
 * @returns Auth context or error response
 */
export async function validateAuth(): Promise<
  { success: true; auth: AuthContext } | { success: false; error: NextResponse }
> {
  const session = await auth();

  if (!session?.user?.id || !session?.user?.email) {
    return {
      success: false,
      error: NextResponse.json({ error: "未授权" }, { status: 401 }),
    };
  }

  // Get user role, permissions, and ban status from database in one query
  const user = await db.user.findUnique({
    where: { id: session.user.id },
    select: {
      id: true,
      email: true,
      role: true,
      canCreateEvents: true,
      isBanned: true,
      isActive: true,
    },
  });

  if (!user) {
    return {
      success: false,
      error: NextResponse.json({ error: "用户不存在" }, { status: 401 }),
    };
  }

  if (user.isBanned || !user.isActive) {
    return {
      success: false,
      error: NextResponse.json({ error: "账号已被封禁或停用" }, { status: 403 }),
    };
  }

  return {
    success: true,
    auth: {
      userId: user.id,
      email: user.email,
      role: user.role,
      canCreateEvents: user.canCreateEvents,
    },
  };
}

/**
 * Require admin permission
 * @returns Auth context if authorized, or error response
 */
export async function requireAdmin(): Promise<
  { success: true; auth: AuthContext } | { success: false; error: NextResponse }
> {
  const authResult = await validateAuth();

  if (!authResult.success) {
    return authResult;
  }

  if (authResult.auth.role !== "ADMIN") {
    return {
      success: false,
      error: NextResponse.json(
        { error: "您没有权限访问此资源" },
        { status: 403 }
      ),
    };
  }

  return authResult;
}

/**
 * Require specific permission with optional resource ownership verification
 */
export async function requirePermission(
  permission: Permission,
  resourceType?: ResourceType,
  resourceId?: string
): Promise<
  { success: true; auth: AuthContext } | { success: false; error: NextResponse }
> {
  const authResult = await validateAuth();

  if (!authResult.success) {
    return authResult;
  }

  // Admin users have all permissions
  if (authResult.auth.role === "ADMIN") {
    return authResult;
  }

  const hasPermission = hasBasePermission(authResult.auth, permission);

  if (!hasPermission) {
    return {
      success: false,
      error: NextResponse.json(
        { error: `您没有权限执行此操作: ${permission}` },
        { status: 403 }
      ),
    };
  }

  if (
    (permission === "EDIT_EVENT" || permission === "DELETE_EVENT") &&
    resourceType &&
    resourceId
  ) {
    const ownsResource = await verifyOwnership(
      authResult.auth.userId,
      resourceType,
      resourceId
    );

    if (!ownsResource) {
      return {
        success: false,
        error: NextResponse.json(
          { error: "您没有权限修改此资源" },
          { status: 403 }
        ),
      };
    }
  }

  return authResult;
}

function hasBasePermission(authContext: AuthContext, permission: Permission): boolean {
  if (authContext.role === "ADMIN") return true;

  switch (permission) {
    case "CREATE_EVENT":
    case "EDIT_EVENT":
    case "DELETE_EVENT":
      return authContext.canCreateEvents === true;
    case "VIEW_ADMIN_PANEL":
    case "MANAGE_USERS":
    case "MANAGE_REPORTS":
    case "MANAGE_COUPONS":
    case "VIEW_ANALYTICS":
      return false;
    default:
      return false;
  }
}

/**
 * Verify user owns the resource (for edit/delete operations)
 */
export async function verifyOwnership(
  userId: string,
  resourceType: ResourceType,
  resourceId: string
): Promise<boolean> {
  try {
    switch (resourceType) {
      case "event": {
        const event = await db.event.findUnique({
          where: { id: resourceId },
          select: { creatorId: true },
        });
        return event?.creatorId === userId;
      }

      case "message": {
        const message = await db.message.findUnique({
          where: { id: resourceId },
          select: { userId: true },
        });
        return message?.userId === userId;
      }

      case "coupon": {
        const coupon = await db.freeCoupon.findUnique({
          where: { id: resourceId },
          select: { userId: true },
        });
        return coupon?.userId === userId;
      }

      case "report": {
        return false;
      }

      case "user": {
        return resourceId === userId;
      }

      default:
        return false;
    }
  } catch (error) {
    console.error(`[Permissions] Error verifying ${resourceType} ownership:`, error);
    return false;
  }
}

/**
 * Log audit event for admin or system actions
 */
export async function logAuditEvent(
  adminId: string,
  action: string,
  targetType: string,
  targetId?: string,
  payload?: Prisma.InputJsonValue
): Promise<void> {
  try {
    if (!adminId || adminId.length === 0) {
      console.warn("[Permissions] Invalid adminId for audit log");
      return;
    }

    const actualAdminId = adminId === "system" ? "SYSTEM" : adminId;

    if (actualAdminId !== "SYSTEM") {
      const admin = await db.user.findUnique({
        where: { id: actualAdminId },
        select: { id: true, role: true },
      });

      if (!admin || admin.role !== "ADMIN") {
        console.warn(
          `[Permissions] Non-admin user ${actualAdminId} attempted audit log`
        );
        return;
      }
    }

    await db.adminAuditLog.create({
      data: {
        adminId: actualAdminId,
        action,
        targetType,
        targetId: targetId || null,
        payload: payload ?? undefined,
      },
    });
  } catch (error) {
    console.error("[Permissions] Failed to log audit event:", error);
  }
}
