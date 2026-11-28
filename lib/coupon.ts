import { db } from "@/lib/db";
import { generateCouponWelcomeText } from "@/lib/claude";
import { customAlphabet } from "nanoid";

// 生成唯一券码：COUP-XXXX-XXXX 格式
function generateCouponCode(): string {
  const nanoid = customAlphabet("ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789", 8);
  const part1 = nanoid(4);
  const part2 = nanoid(4);
  return `COUP-${part1}-${part2}`;
}

// 生成邀请码：6位大写字母数字
function generateInviteCodeStr(): string {
  const nanoid = customAlphabet("ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789", 6);
  return nanoid();
}

// 为用户发放一张免费券
export async function issueCoupon(
  userId: string,
  userName: string,
  reason: "REGISTER" | "INVITED_SOMEONE"
) {
  const welcomeText = await generateCouponWelcomeText(userName);
  const expiresAt = new Date();
  expiresAt.setDate(expiresAt.getDate() + 90);

  let code = generateCouponCode();
  let retries = 0;
  while (retries < 5) {
    const exists = await db.freeCoupon.findUnique({ where: { code } });
    if (!exists) break;
    code = generateCouponCode();
    retries++;
  }

  return db.freeCoupon.create({
    data: {
      code,
      userId,
      welcomeText,
      expiresAt,
      reason,
    },
  });
}

// 确保用户有邀请码，没有则创建
export async function ensureInviteCode(userId: string): Promise<string> {
  const existing = await db.inviteCode.findFirst({
    where: { ownerId: userId, isActive: true },
  });
  if (existing) return existing.code;

  let code = generateInviteCodeStr();
  let retries = 0;
  while (retries < 5) {
    const exists = await db.inviteCode.findUnique({ where: { code } });
    if (!exists) break;
    code = generateInviteCodeStr();
    retries++;
  }

  const inviteCode = await db.inviteCode.create({
    data: { code, ownerId: userId },
  });
  return inviteCode.code;
}

// 获取用户的有效券（未使用、未过期）
export async function getValidCoupons(userId: string) {
  const now = new Date();
  return db.freeCoupon.findMany({
    where: {
      userId,
      isUsed: false,
      expiresAt: { gt: now },
    },
    orderBy: { expiresAt: "asc" },
  });
}

export class CouponRedemptionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CouponRedemptionError";
  }
}

// 使用券报名免费/免押金活动（收费活动须走 /api/events/[id]/reserve 支付押金流程）
export async function redeemCouponForEvent(
  userId: string,
  couponCode: string,
  eventId: string
) {
  const now = new Date();

  return db.$transaction(async (tx) => {
    // 1. Lock the Event row to serialize capacity checks and prevent overselling
    await tx.$queryRaw`SELECT id FROM "Event" WHERE id = ${eventId} FOR UPDATE`;

    const event = await tx.event.findUnique({
      where: { id: eventId },
      include: {
        _count: {
          select: { attendances: { where: { status: "CONFIRMED" } } },
        },
      },
    });

    if (!event) {
      throw new CouponRedemptionError("活动不存在");
    }

    if (event.status !== "UPCOMING") {
      throw new CouponRedemptionError("该活动已无法报名");
    }

    if (event.date <= now) {
      throw new CouponRedemptionError("该活动已开始或已结束");
    }

    if (event.priceAmount > 0) {
      throw new CouponRedemptionError("需支付保证金的活动请在报名弹窗中使用优惠券");
    }

    if (event._count.attendances >= event.maxAttendees) {
      throw new CouponRedemptionError("活动人数已满");
    }

    // 2. Check existing attendance
    const existing = await tx.eventAttendance.findUnique({
      where: {
        eventId_userId: { eventId, userId },
      },
    });

    if (existing && (existing.status === "CONFIRMED" || existing.status === "PENDING")) {
      throw new CouponRedemptionError("你已报名此活动");
    }

    // 3. Validate coupon ownership & atomically claim it
    const coupon = await tx.freeCoupon.findUnique({
      where: { code: couponCode },
    });

    if (!coupon) {
      throw new CouponRedemptionError("券码不存在");
    }

    if (coupon.userId !== userId) {
      throw new CouponRedemptionError("该券不属于你");
    }

    if (coupon.isUsed) {
      throw new CouponRedemptionError("该券已被使用");
    }

    if (coupon.expiresAt < now) {
      throw new CouponRedemptionError("该券已过期");
    }

    const claimed = await tx.freeCoupon.updateMany({
      where: {
        id: coupon.id,
        userId,
        isUsed: false,
        expiresAt: { gt: now },
      },
      data: {
        isUsed: true,
        usedAt: now,
        usedForEventId: eventId,
      },
    });

    if (claimed.count !== 1) {
      throw new CouponRedemptionError("该券已被使用或已过期");
    }

    const updatedCoupon = await tx.freeCoupon.findUnique({
      where: { id: coupon.id },
    });

    // 4. Confirm attendance
    const attendance = await tx.eventAttendance.upsert({
      where: {
        eventId_userId: { eventId, userId },
      },
      create: {
        eventId,
        userId,
        status: "CONFIRMED",
        paidAt: now,
        paymentId: `COUPON:${coupon.id}`,
      },
      update: {
        status: "CONFIRMED",
        paidAt: now,
        paymentId: `COUPON:${coupon.id}`,
      },
    });

    return { coupon: updatedCoupon, attendance };
  });
}

// 为用户特赠一张餐券（管理员手动发放）
export async function issueAdminCoupon(
  userId: string,
  welcomeText: string,
  daysValid: number = 90
) {
  const expiresAt = new Date();
  expiresAt.setDate(expiresAt.getDate() + daysValid);

  let code = generateCouponCode();
  let retries = 0;
  while (retries < 5) {
    const exists = await db.freeCoupon.findUnique({ where: { code } });
    if (!exists) break;
    code = generateCouponCode();
    retries++;
  }

  const cleanWelcomeText = welcomeText.trim().startsWith("[专属赠券]")
    ? welcomeText.trim()
    : `[专属赠券] ${welcomeText.trim()}`;

  return db.freeCoupon.create({
    data: {
      code,
      userId,
      welcomeText: cleanWelcomeText,
      expiresAt,
      reason: "REGISTER",
    },
  });
}

// 校验邀请码规则 (共享业务逻辑)
export async function validateInviteCode(code: string, newUserId?: string) {
  const trimmedCode = code.trim().toUpperCase();
  const invite = await db.inviteCode.findUnique({
    where: { code: trimmedCode },
  });

  if (!invite) {
    return { valid: false, error: "优惠券码或邀请码不存在，请检查后重试" };
  }
  if (!invite.isActive) {
    return { valid: false, error: "该邀请码已失效" };
  }
  if (newUserId && invite.ownerId === newUserId) {
    return { valid: false, error: "不能使用自己的邀请码" };
  }

  if (newUserId) {
    const existingUsage = await db.inviteCodeUsage.findUnique({
      where: { newUserId },
    });
    if (existingUsage) {
      return { valid: false, error: "您已使用过邀请码，无法重复使用邀请码" };
    }
  }

  return { valid: true, invite };
}
