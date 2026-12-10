import { requireAdminOrOpsKey } from "@/lib/api-helpers";
import { logAdminAction } from "@/lib/admin-audit";
import { resolveAmapLocation } from "@/lib/amap";
import { db } from "@/lib/db";
import { createEventSchema, formatValidationErrors } from "@/lib/validation";
import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";

export async function POST(req: NextRequest) {
  try {
    const authResult = await requireAdminOrOpsKey(req);
    if (authResult.error) return authResult.error;

    const body = await req.json();
    const dryRun = Boolean(body?.dryRun);

    const parsed = createEventSchema.safeParse({
      ...body,
      maxAttendees:
        body?.maxAttendees !== undefined ? Number(body.maxAttendees) : undefined,
      priceAmount:
        body?.priceAmount !== undefined ? Number(body.priceAmount) : undefined,
    });

    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "请检查活动参数格式",
          details: formatValidationErrors(parsed.error),
        },
        { status: 400 }
      );
    }

    const {
      title,
      description,
      type,
      city,
      address,
      date,
      maxAttendees,
      priceAmount,
      imageUrl,
      estimatedSpend,
      estimatedSpicy,
      estimatedCuisine,
      alcoholPolicy,
    } = parsed.data;

    const resolvedLocation = address
      ? await resolveAmapLocation(address, city)
      : null;

    const eventData = {
      title,
      description: description ?? null,
      type,
      city,
      address: address ?? null,
      latitude: resolvedLocation?.latitude ?? null,
      longitude: resolvedLocation?.longitude ?? null,
      date: new Date(date),
      maxAttendees: maxAttendees ?? 6,
      priceAmount: priceAmount ?? 0,
      imageUrl: imageUrl ?? null,
      estimatedSpend: estimatedSpend ?? null,
      estimatedSpicy: estimatedSpicy ?? null,
      estimatedCuisine: estimatedCuisine ?? null,
      alcoholPolicy: alcoholPolicy ?? null,
      creatorId: authResult.userId,
      status: "UPCOMING" as const,
    };

    if (dryRun) {
      return NextResponse.json({
        dryRun: true,
        actor: authResult.actor,
        preview: eventData,
        amapResolved: resolvedLocation,
      });
    }

    const event = await db.event.create({
      data: eventData,
    });

    await logAdminAction({
      adminId: authResult.userId,
      action: "EVENT_CREATE",
      targetType: "Event",
      targetId: event.id,
      payload: {
        title: event.title,
        city: event.city,
        type: event.type,
        date: event.date.toISOString(),
        maxAttendees: event.maxAttendees,
        priceAmount: event.priceAmount,
        actor: authResult.actor,
      },
    });

    revalidatePath("/events");
    revalidatePath("/dashboard");

    return NextResponse.json({ event }, { status: 201 });
  } catch (error) {
    console.error("Event creation error:", error);
    return NextResponse.json(
      { error: "创建失败，请重试" },
      { status: 500 }
    );
  }
}
