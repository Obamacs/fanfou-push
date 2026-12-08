import { requireAdminOrOpsKey } from "@/lib/api-helpers";
import { logAdminAction } from "@/lib/admin-audit";
import { db } from "@/lib/db";
import { updateEventSchema, formatValidationErrors } from "@/lib/validation";
import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

const adminUpdateEventSchema = updateEventSchema.extend({
  date: z
    .string()
    .refine((d) => !Number.isNaN(new Date(d).getTime()), "活动时间格式无效")
    .optional(),
  status: z.enum(["UPCOMING", "ONGOING", "COMPLETED", "CANCELLED"]).optional(),
});

export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ eventId: string }> }
) {
  try {
    const authResult = await requireAdminOrOpsKey(req);
    if (authResult.error) return authResult.error;

    const { eventId } = await params;
    const body = await req.json();

    const result = adminUpdateEventSchema.safeParse({
      ...body,
      ...(body?.maxAttendees !== undefined && {
        maxAttendees: Number(body.maxAttendees),
      }),
      ...(body?.priceAmount !== undefined && {
        priceAmount: Number(body.priceAmount),
      }),
    });

    if (!result.success) {
      return NextResponse.json(
        { error: "参数无效", details: formatValidationErrors(result.error) },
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
      status,
    } = result.data;

    const event = await db.event.update({
      where: { id: eventId },
      data: {
        ...(title !== undefined && { title }),
        ...(description !== undefined && { description }),
        ...(type !== undefined && { type }),
        ...(city !== undefined && { city }),
        ...(address !== undefined && { address }),
        ...(date !== undefined && { date: new Date(date) }),
        ...(maxAttendees !== undefined && { maxAttendees }),
        ...(priceAmount !== undefined && { priceAmount }),
        ...(imageUrl !== undefined && { imageUrl }),
        ...(estimatedSpend !== undefined && { estimatedSpend }),
        ...(estimatedSpicy !== undefined && { estimatedSpicy }),
        ...(estimatedCuisine !== undefined && { estimatedCuisine }),
        ...(alcoholPolicy !== undefined && { alcoholPolicy }),
        ...(status !== undefined && { status }),
      },
    });

    await logAdminAction({
      adminId: authResult.userId,
      action: "EVENT_UPDATE",
      targetType: "Event",
      targetId: event.id,
      payload: {
        updatedFields: Object.keys(result.data),
        status: event.status,
        actor: authResult.actor,
      },
    });

    revalidatePath("/events");
    revalidatePath(`/events/${eventId}`);

    return NextResponse.json({ event });
  } catch (error) {
    console.error("Event update error:", error);
    return NextResponse.json(
      { error: "更新失败，请重试" },
      { status: 500 }
    );
  }
}
