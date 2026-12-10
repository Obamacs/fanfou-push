import { auth } from "@/lib/auth";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { resolveAmapLocation } from "@/lib/amap";
import { getDefaultMaxAttendees } from "@/lib/activity-types";
import { EVENT_TYPES } from "@/lib/constants";
import { createEventSchema, formatValidationErrors } from "@/lib/validation";
import { requirePermission, logAuditEvent } from "@/lib/permissions";
import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";

export async function GET(req: NextRequest) {
  try {
    const session = await auth();
    const requesterId = session?.user?.id ?? null;
    const isAdmin = session?.user?.role === "ADMIN";

    const searchParams = req.nextUrl.searchParams;
    const city = searchParams.get("city");
    const type = searchParams.get("type");

    const where: Prisma.EventWhereInput = {
      status: { not: "CANCELLED" },
    };

    if (city) {
      where.city = { contains: city, mode: "insensitive" };
    }

    if (type && (EVENT_TYPES as readonly string[]).includes(type)) {
      where.type = type;
    }

    const events = await db.event.findMany({
      where,
      include: {
        creator: {
          select: { id: true, name: true, avatarUrl: true },
        },
        _count: {
          select: {
            attendances: {
              where: { status: "CONFIRMED" },
            },
          },
        },
      },
      orderBy: { date: "asc" },
      take: 20,
    });

    const now = Date.now();
    const redactedEvents = events.map((event) => {
      const revealAt = new Date(event.date).getTime() - 24 * 60 * 60 * 1000;
      const isAddressRevealed =
        now >= revealAt ||
        (requesterId !== null && event.creatorId === requesterId) ||
        isAdmin;

      if (isAddressRevealed) {
        return event;
      }

      return {
        ...event,
        address: null,
        latitude: null,
        longitude: null,
      };
    });

    return NextResponse.json({ events: redactedEvents });
  } catch (error) {
    console.error("Failed to fetch events:", error);
    return NextResponse.json(
      { error: "查询活动失败" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const authResult = await requirePermission("CREATE_EVENT");
    if (!authResult.success) {
      return authResult.error;
    }

    const userId = authResult.auth.userId;
    const isAdmin = authResult.auth.role === "ADMIN";

    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json(
        { error: "请求体格式无效" },
        { status: 400 }
      );
    }

    const validation = createEventSchema.safeParse(body);
    if (!validation.success) {
      return NextResponse.json(
        {
          error: "数据验证失败",
          details: formatValidationErrors(validation.error),
        },
        { status: 400 }
      );
    }

    const {
      title,
      titleEn,
      type,
      city,
      address,
      date,
      maxAttendees,
      priceAmount,
      description,
      descriptionEn,
      imageUrl,
      matchId,
      autoInviteMembers,
      estimatedSpend,
      estimatedSpicy,
      estimatedCuisine,
      alcoholPolicy,
      activityMeta,
    } = validation.data;

    if (matchId && !isAdmin) {
      const membership = await db.matchMember.findUnique({
        where: {
          matchId_userId: { matchId, userId },
        },
        select: { userId: true },
      });
      if (!membership) {
        return NextResponse.json(
          { error: "您无权关联此匹配小组" },
          { status: 403 }
        );
      }
    }

    const eventDate = new Date(date);
    const max = Math.max(2, Math.min(200, maxAttendees || getDefaultMaxAttendees(type)));
    const price = Math.max(0, Math.min(10000, priceAmount || 0));
    const resolvedLocation = address
      ? await resolveAmapLocation(address, city)
      : null;

    const event = await db.$transaction(async (tx) => {
      const newEvent = await tx.event.create({
        data: {
          title,
          titleEn: titleEn || null,
          type,
          city,
          address,
          latitude: resolvedLocation?.latitude ?? null,
          longitude: resolvedLocation?.longitude ?? null,
          date: eventDate,
          maxAttendees: max,
          priceAmount: price,
          description,
          descriptionEn: descriptionEn || null,
          imageUrl,
          creatorId: userId,
          status: "UPCOMING",
          matchId: matchId || null,
          estimatedSpend: estimatedSpend || null,
          estimatedSpicy: estimatedSpicy || null,
          estimatedCuisine: estimatedCuisine || null,
          alcoholPolicy: alcoholPolicy || null,
          ...(activityMeta
            ? { activityMeta: activityMeta as Prisma.InputJsonValue }
            : {}),
        },
        include: {
          creator: {
            select: { id: true, name: true, avatarUrl: true },
          },
        },
      });

      if (!isAdmin) {
        await tx.eventAttendance.create({
          data: {
            eventId: newEvent.id,
            userId,
            status: "CONFIRMED",
          },
        });
      }

      if (matchId && autoInviteMembers && Array.isArray(autoInviteMembers)) {
        const matchMembers = await tx.matchMember.findMany({
          where: {
            matchId,
            userId: { in: autoInviteMembers },
          },
          select: { userId: true },
        });

        const validMemberIds = matchMembers
          .map((m) => m.userId)
          .filter((id) => id !== userId);

        if (validMemberIds.length > 0) {
          await tx.eventAttendance.createMany({
            data: validMemberIds.map((memberId: string) => ({
              eventId: newEvent.id,
              userId: memberId,
              status: "CONFIRMED",
            })),
            skipDuplicates: true,
          });
        }
      }

      return newEvent;
    });

    if (isAdmin) {
      await logAuditEvent(userId, "CREATE_EVENT", "Event", event.id, {
        title: event.title,
        type: event.type,
        city: event.city,
      });
    }

    revalidatePath("/events");

    return NextResponse.json({ event }, { status: 201 });
  } catch (error) {
    console.error("Event creation error:", error);
    return NextResponse.json(
      { error: "创建活动失败" },
      { status: 500 }
    );
  }
}
