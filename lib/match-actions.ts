import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { buildAnswerMap, calculateActivityScore, selectBalancedGroup } from "@/lib/matching";

const MATCH_USER_SELECT = {
  id: true,
  city: true,
  ageGroup: true,
  gender: true,
  isOnboarded: true,
  isActive: true,
  isBanned: true,
  relationshipGoal: true,
  smokingHabit: true,
  drinkingHabit: true,
  wantsChildren: true,
  interests: { select: { interest: { select: { id: true, name: true } } } },
  answers: { select: { questionId: true, answer: true } },
} as const;

export async function findMatch(activityType?: string) {
  const session = await auth();
  if (!session?.user?.id) {
    return { error: "未授权" };
  }
  const userId = session.user.id;

  const [user, existingMatch, blocks] = await Promise.all([
    db.user.findUnique({
      where: { id: userId },
      select: MATCH_USER_SELECT,
    }),
    db.matchMember.findFirst({
      where: {
        userId,
        match: { status: { in: ["PENDING", "CONFIRMED"] } },
      },
      select: { matchId: true },
    }),
    db.block.findMany({
      where: {
        OR: [{ blockerId: userId }, { blockedId: userId }],
      },
      select: { blockerId: true, blockedId: true },
    }),
  ]);

  if (!user || user.isBanned || !user.isActive) return { error: "用户不存在" };
  if (!user.isOnboarded) return { error: "请先完成个人资料引导流程" };
  if (existingMatch) return { error: "你已有一个活跃的匹配，请先完成或取消它" };

  const blockedIds = new Set<string>();
  for (const b of blocks) {
    blockedIds.add(b.blockerId === userId ? b.blockedId : b.blockerId);
  }

  // Fetch same-city eligible candidates in a single query; prioritize same ageGroup in memory
  const allCandidates = await db.user.findMany({
    where: {
      id: { notIn: [userId, ...blockedIds] },
      city: user.city,
      isOnboarded: true,
      isActive: true,
      isBanned: false,
      matchMemberships: {
        none: { match: { status: { in: ["PENDING", "CONFIRMED"] } } },
      },
    },
    take: 200,
    select: MATCH_USER_SELECT,
  });

  const sameAgeCandidates = allCandidates.filter((c) => c.ageGroup === user.ageGroup);
  const candidates = sameAgeCandidates.length >= 6 ? sameAgeCandidates : allCandidates;

  if (candidates.length < 3) {
    return { error: "附近暂时没有合适的匹配，请稍后重试" };
  }

  const userAnswerMap = buildAnswerMap(user.answers);
  const scoredCandidates = candidates.map((candidate) => ({
    ...candidate,
    score: calculateActivityScore(user, candidate, activityType || "", userAnswerMap),
  }));

  const selectedCandidates = selectBalancedGroup(user, scoredCandidates, 6, 3);

  const match = await db.match.create({
    data: {
      status: "PENDING",
      city: user.city || "上海",
      ageGroup: user.ageGroup || "26-35",
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      members: {
        create: [
          { userId, confirmed: false },
          ...selectedCandidates.map((c) => ({
            userId: c.id,
            confirmed: false,
          })),
        ],
      },
    },
  });

  return { matchId: match.id };
}

export async function confirmMatch(matchId: string) {
  const session = await auth();
  if (!session?.user?.id) {
    return { error: "未授权" };
  }

  const match = await db.match.findUnique({
    where: { id: matchId },
    include: { members: true },
  });

  if (!match) {
    return { error: "匹配不存在" };
  }

  const member = match.members.find((m) => m.userId === session.user?.id);
  if (!member) {
    return { error: "你不是此匹配的成员" };
  }

  if (match.status === "EXPIRED" || match.status === "CANCELLED") {
    return { error: "此匹配已过期或已取消" };
  }

  await db.$transaction(async (tx) => {
    await tx.matchMember.update({
      where: { matchId_userId: { matchId, userId: session.user!.id! } },
      data: { confirmed: true },
    });

    const [confirmedCount, totalCount] = await Promise.all([
      tx.matchMember.count({ where: { matchId, confirmed: true } }),
      tx.matchMember.count({ where: { matchId } }),
    ]);

    if (confirmedCount === totalCount && confirmedCount > 0) {
      await tx.match.update({
        where: { id: matchId },
        data: { status: "CONFIRMED" },
      });
    }
  });

  return { success: true };
}
