import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

function buildDatabaseUrl(): string | undefined {
  const raw = process.env.DATABASE_URL;
  if (!raw) return undefined;

  try {
    const parsed = new URL(raw);
    // Cap per-instance connections on serverless runtimes to stay well within
    // Supabase Session Pooler limits (pool_size: 15 across all concurrent lambdas).
    if (!parsed.searchParams.has("connection_limit")) {
      const limit = process.env.PRISMA_CONNECTION_LIMIT || (process.env.VERCEL ? "2" : "5");
      parsed.searchParams.set("connection_limit", limit);
    }
    if (!parsed.searchParams.has("pool_timeout")) {
      parsed.searchParams.set("pool_timeout", "20");
    }
    return parsed.toString();
  } catch {
    return raw;
  }
}

function createPrismaClient(): PrismaClient {
  const url = buildDatabaseUrl();
  return new PrismaClient({
    ...(url ? { datasources: { db: { url } } } : {}),
    log: process.env.NODE_ENV === "development" ? ["query"] : [],
  });
}

export const db = globalForPrisma.prisma ?? createPrismaClient();

// Persist singleton across warm invocations in both dev and serverless production
globalForPrisma.prisma = db;
