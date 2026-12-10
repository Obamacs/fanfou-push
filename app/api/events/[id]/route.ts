import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { resolveAmapLocation } from "@/lib/amap";
import { updateEventSchema, formatValidationErrors } from "@/lib/validation";
import { Prisma } from "@prisma/client";
import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const session = await auth();
    const requesterId = session?.user?.id ?? null;

    const [event, requester] = await Promise.all([
      db.event.findUnique({
        where: { id },
        include: {
          creator: {
            select: { id: true, name: true, avatarUrl: true },
          },
          attendances: {
            where: {
              status: { in: ["CONFIRMED", "PENDING", "WAITLISTED"] },
            },
            include: {
              user: {
                select: { id: true, name: true, avatarUrl: true },
              },
            },
            orderBy: { joinedAt: "asc" },
          },
          _count: {
            select: {
              attendances: {
                where: { status: "CONFIRMED" },
              },
            },
          },
        },
      }),
      requesterId
        ? db.user.findUnique({
            where: { id: requesterId },
            select: { role: true, isBanned: true, isActive: true },
          })
        : Promise.resolve(null),
    ]);

    if (!event) {
      return NextResponse.json({ error: "活动不存在" }, { status: 404 });
    }

    const isAdmin =
      Boolean(requester && !requester.isBanned && requester.isActive && requester.role === "ADMIN");
    const isCreator = requesterId !== null && event.creatorId === requesterId;
    const now = new Date();
    const eventTime = new Date(event.date);
    const revealAddressAt = new Date(eventTime.getTime() - 24 * 60 * 60 * 1000);

    const isAddressRevealed = now >= revealAddressAt || isCreator || isAdmin;
    const isAttendeeRevealed = now >= eventTime || isCreator || isAdmin;

    const safeEvent = {
      ...event,
      address: isAddressRevealed ? event.address : null,
      latitude: isAddressRevealed ? event.latitude : null,
      longitude: isAddressRevealed ? event.longitude : null,
      attendances: isAttendeeRevealed
        ? event.attendances
        : event.attendances.map((a) => ({
            ...a,
            user:
              requesterId && a.userId === requesterId
                ? a.user
                : { id: a.user.id, name: "神秘饭友", avatarUrl: null },
          })),
    };

    return NextResponse.json({ event: safeEvent });
  } catch {
    return NextResponse.json(
      { error: "查询活动失败" },
      { status: 500 }
    );
  }
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const session = await auth();

    if (!session?.user?.id) {
      return NextResponse.json({ error: "未授权" }, { status: 401 });
    }

    const userId = session.user.id as string;

    const [event, actor] = await Promise.all([
      db.event.findUnique({ where: { id } }),
      db.user.findUnique({
        where: { id: userId },
        select: { role: true, isBanned: true, isActive: true },
      }),
    ]);

    if (!actor || actor.isBanned || !actor.isActive) {
      return NextResponse.json({ error: "账号已被封禁或停用" }, { status: 403 });
    }

    if (!event) {
      return NextResponse.json({ error: "活动不存在" }, { status: 404 });
    }

    const isAdmin = actor.role === "ADMIN";
    if (event.creatorId !== userId && !isAdmin) {
      return NextResponse.json(
        { error: "只有活动发起人或管理员可以编辑" },
        { status: 403 }
      );
    }

    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: "请求体格式无效" }, { status: 400 });
    }

    const validation = updateEventSchema.safeParse(body);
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
      estimatedSpend,
      estimatedSpicy,
      estimatedCuisine,
      alcoholPolicy,
      activityMeta,
    } = validation.data;

    const updateData: Prisma.EventUpdateInput = {};
    if (title !== undefined) updateData.title = title;
    if (titleEn !== undefined) updateData.titleEn = titleEn;
    if (type !== undefined) updateData.type = type;
    if (city !== undefined) updateData.city = city;
    if (address !== undefined) {
      updateData.address = address;
      if (address && address.trim().length > 0) {
        const resolved = await resolveAmapLocation(address, city || event.city);
        if (resolved) {
          updateData.latitude = resolved.latitude;
          updateData.longitude = resolved.longitude;
        }
      }
    }
    if (date !== undefined) updateData.date = new Date(date);
    if (maxAttendees !== undefined)
      updateData.maxAttendees = Math.max(2, Math.min(isAdmin ? 200 : 20, maxAttendees));
    if (priceAmount !== undefined)
      updateData.priceAmount = Math.max(0, priceAmount);
    if (description !== undefined) updateData.description = description;
    if (descriptionEn !== undefined) updateData.descriptionEn = descriptionEn;
    if (imageUrl !== undefined) updateData.imageUrl = imageUrl;
    if (estimatedSpend !== undefined) updateData.estimatedSpend = estimatedSpend;
    if (activityMeta !== undefined) {
      updateData.activityMeta =
        activityMeta === null
          ? Prisma.JsonNull
          : (activityMeta as Prisma.InputJsonValue);
    }
    if (estimatedSpicy !== undefined) updateData.estimatedSpicy = estimatedSpicy;
    if (estimatedCuisine !== undefined) updateData.estimatedCuisine = estimatedCuisine;
    if (alcoholPolicy !== undefined) updateData.alcoholPolicy = alcoholPolicy;

    const updated = await db.event.update({
      where: { id },
      data: updateData,
      include: {
        creator: {
          select: { id: true, name: true, avatarUrl: true },
        },
      },
    });

    revalidatePath("/events");
    revalidatePath(`/events/${id}`);
    revalidatePath("/admin/events");

    return NextResponse.json({ event: updated });
  } catch (error) {
    console.error("Event update error:", error);
    return NextResponse.json(
      { error: "编辑活动失败" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const session = await auth();

    if (!session?.user?.id) {
      return NextResponse.json({ error: "未授权" }, { status: 401 });
    }

    const userId = session.user.id as string;
    const [event, actor] = await Promise.all([
      db.event.findUnique({ where: { id } }),
      db.user.findUnique({
        where: { id: userId },
        select: { role: true, isBanned: true, isActive: true },
      }),
    ]);

    if (!actor || actor.isBanned || !actor.isActive) {
      return NextResponse.json({ error: "账号已被封禁或停用" }, { status: 403 });
    }

    if (!event) {
      return NextResponse.json({ error: "活动不存在" }, { status: 404 });
    }

    const isCreator = event.creatorId === userId;
    const isAdmin = actor.role === "ADMIN";

    if (!isCreator && !isAdmin) {
      return NextResponse.json(
        { error: "只有活动发起人或管理员可以删除" },
        { status: 403 }
      );
    }

    await db.event.delete({
      where: { id },
    });

    revalidatePath("/events");
    revalidatePath(`/events/${id}`);
    revalidatePath("/admin/events");

    return new NextResponse(null, { status: 204 });
  } catch (error) {
    console.error("Event delete error:", error);
    return NextResponse.json(
      { error: "删除活动失败" },
      { status: 500 }
    );
  }
}
