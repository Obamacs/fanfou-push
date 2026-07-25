import { cache } from "react";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";

/**
 * Fetches the current user, deduplicated across every call within a single
 * request via React's cache() — so the layout, a page, and any nested
 * component can each call this without triggering repeat DB round-trips.
 */
export const getCurrentUser = cache(async () => {
  const session = await auth();
  if (!session?.user?.id) return null;

  return db.user.findUnique({
    where: { id: session.user.id },
    include: {
      _count: {
        select: {
          interests: true,
          eventAttendances: { where: { event: { status: "UPCOMING" } } },
          matchMemberships: { where: { match: { status: { in: ["PENDING", "CONFIRMED"] } } } },
        },
      },
    },
  });
});
