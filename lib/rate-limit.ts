import { randomUUID } from "crypto";
import { db } from "./db";

interface RateLimitOptions {
  maxRequests: number;
  windowMs: number;
}

// Local in-memory cache fallback for serverless container instances when database is unreachable
const memoryFallback = new Map<string, { count: number; resetAt: Date }>();

// Lazy cleanup of expired entries — runs at most once per 10 minutes
let lastCleanup = 0;
async function cleanupExpired() {
  const now = Date.now();
  if (now - lastCleanup < 10 * 60 * 1000) return;
  lastCleanup = now;
  try {
    await db.rateLimit.deleteMany({
      where: { resetAt: { lte: new Date() } },
    });
  } catch {
    // ignore cleanup failures
  }
}

/**
 * Atomic PostgreSQL rate limiter. Works across Vercel serverless instances
 * without TOCTOU races.
 */
export async function checkRateLimit(
  key: string,
  options: RateLimitOptions
): Promise<{ allowed: boolean; retryAfter?: number }> {
  const now = new Date();
  const resetAt = new Date(now.getTime() + options.windowMs);

  void cleanupExpired();

  try {
    const rows = await db.$queryRaw<Array<{ count: number; resetAt: Date }>>`
      INSERT INTO "RateLimit" ("id", "key", "count", "resetAt", "createdAt")
      VALUES (${randomUUID()}, ${key}, 1, ${resetAt}, NOW())
      ON CONFLICT ("key") DO UPDATE
      SET
        "count" = CASE WHEN "RateLimit"."resetAt" <= NOW() THEN 1 ELSE "RateLimit"."count" + 1 END,
        "resetAt" = CASE WHEN "RateLimit"."resetAt" <= NOW() THEN ${resetAt} ELSE "RateLimit"."resetAt" END
      RETURNING "count", "resetAt"
    `;

    const current = rows[0];
    if (!current) {
      return { allowed: true };
    }

    if (current.count > options.maxRequests) {
      const retryAfter = Math.max(
        1,
        Math.ceil((new Date(current.resetAt).getTime() - Date.now()) / 1000)
      );
      return { allowed: false, retryAfter };
    }

    return { allowed: true };
  } catch (error) {
    console.error("Rate limiter database fallback triggered:", error);
    try {
      const fallbackNow = new Date();
      const fallbackResetAt = new Date(fallbackNow.getTime() + options.windowMs);
      const entry = memoryFallback.get(key);

      if (!entry || entry.resetAt <= fallbackNow) {
        memoryFallback.set(key, { count: 1, resetAt: fallbackResetAt });
        return { allowed: true };
      }

      if (entry.count >= options.maxRequests) {
        const retryAfter = Math.max(
          1,
          Math.ceil((entry.resetAt.getTime() - fallbackNow.getTime()) / 1000)
        );
        return { allowed: false, retryAfter };
      }

      entry.count += 1;
      return { allowed: true };
    } catch {
      return { allowed: true };
    }
  }
}

/**
 * Refunds a rate limit token. Useful when an operation fails (e.g., email sending fails)
 * and we don't want to penalize the user.
 */
export async function refundRateLimit(key: string): Promise<void> {
  try {
    await db.rateLimit.updateMany({
      where: { key, count: { gt: 0 } },
      data: { count: { decrement: 1 } },
    });
  } catch {
    try {
      const entry = memoryFallback.get(key);
      if (entry && entry.count > 0) {
        entry.count -= 1;
      }
    } catch {
      // ignore
    }
  }
}

export async function checkRateLimitWithCleanup(
  key: string,
  options: RateLimitOptions
): Promise<{ allowed: boolean; retryAfter?: number }> {
  return checkRateLimit(key, options);
}
