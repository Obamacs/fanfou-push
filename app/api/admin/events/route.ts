import { requireAdminOrOpsKey } from "@/lib/api-helpers";
import { db } from "@/lib/db";
import type { EventStatus, Prisma } from "@prisma/client";
import { NextRequest, NextResponse } from "next/server";

const VALID_STATUSES = new Set<EventStatus>([
  "UPCOMING",
  "ONGOING",
  "COMPLETED",
  "CANCELLED",
]);

export async function GET(req: NextRequest) {
  try {
    const authResult = await requireAdminOrOpsKey(req);
    if (authResult.error) return authResult.error;

    const { searchParams } = new URL(req.url);
    const page = Math.max(parseInt(searchParams.get("page") || "1", 10) || 1, 1);
    const limit = Math.min(Math.max(parseInt(searchParams.get("limit") || "100", 10) || 100, 1), 100);
    const skip = (page - 1) * limit;
    const statusParam = searchParams.get("status")?.toUpperCase() as EventStatus | undefined;
    const cityParam = searchParams.get("city")?.trim();

    const where: Prisma.EventWhereInput = {};
    if (statusParam && VALID_STATUSES.has(statusParam)) {
      where.status = statusParam;
    }
    if (cityParam) {
      where.city = { contains: cityParam, mode: "insensitive" };
    }

    const events = await db.event.findMany({
      where,
      select: {
        id: true,
        title: true,
        description: true,
        city: true,
        address: true,
        type: true,
        status: true,
        date: true,
        maxAttendees: true,
        priceAmount: true,
        estimatedSpend: true,
        estimatedSpicy: true,
        estimatedCuisine: true,
        alcoholPolicy: true,
        imageUrl: true,
        createdAt: true,
        creator: {
          select: { name: true, email: true },
        },
        _count: {
          select: { attendances: true, reviews: true },
        },
      },
      orderBy: { createdAt: "desc" },
      skip,
      take: limit,
    });

    return NextResponse.json({ events });
  } catch (error) {
    console.error("Events fetch error:", error);
    return NextResponse.json(
      { error: "获取活动列表失败" },
      { status: 500 }
    );
  }
}
