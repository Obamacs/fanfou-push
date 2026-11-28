import { cache } from "react";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";

/**
 * Fetches the current user with an explicit safe column selection
 * (never exposing passwordHash), deduplicated across every call within
 * a single request via React's cache().
 */
export const getCurrentUser = cache(async () => {
  const session = await auth();
  if (!session?.user?.id) return null;

  return db.user.findUnique({
    where: { id: session.user.id },
    select: {
      id: true,
      email: true,
      phone: true,
      name: true,
      avatarUrl: true,
      city: true,
      age: true,
      ageGroup: true,
      gender: true,
      bio: true,
      isOnboarded: true,
      isActive: true,
      isBanned: true,
      role: true,
      canCreateEvents: true,
      isPro: true,
      proExpireAt: true,
      subscriptionStatus: true,
      averageRating: true,
      ratingCount: true,
      refundMethod: true,
      refundAccount: true,
      refundRealName: true,
    },
  });
});

export const getDashboardCounts = cache(async (userId: string) => {
  const [interests, eventAttendances, matchMemberships] = await Promise.all([
    db.userInterest.count({ where: { userId } }),
    db.eventAttendance.count({
      where: { userId, event: { status: "UPCOMING" } },
    }),
    db.matchMember.count({
      where: { userId, match: { status: { in: ["PENDING", "CONFIRMED"] } } },
    }),
  ]);

  return { interests, eventAttendances, matchMemberships };
});
