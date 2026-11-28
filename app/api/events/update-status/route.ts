import { NextRequest, NextResponse } from "next/server";
import { EventStatus } from "@prisma/client";
import { db } from "@/lib/db";
import { assertCronAuthorized } from "@/lib/cron-auth";
import { calculateEventStatus, batchUpdateEventStatuses } from "@/lib/event-utils";

export async function POST(req: NextRequest) {
  const unauthorized = assertCronAuthorized(req);
  if (unauthorized) return unauthorized;

  try {
    const body = await req.json();
    const eventId = typeof body?.eventId === "string" ? body.eventId : "";

    if (!eventId) {
      return NextResponse.json({ error: "eventId is required" }, { status: 400 });
    }

    const event = await db.event.findUnique({
      where: { id: eventId },
      select: { id: true, date: true, status: true },
    });

    if (!event) {
      return NextResponse.json({ error: "Event not found" }, { status: 404 });
    }

    const newStatus: EventStatus = calculateEventStatus(event.date, event.status);

    if (newStatus !== event.status) {
      await db.event.update({
        where: { id: eventId },
        data: { status: newStatus },
      });
    }

    return NextResponse.json({
      success: true,
      eventId,
      status: newStatus,
      updated: newStatus !== event.status,
    });
  } catch (error) {
    console.error("[EventStatus] Error updating event status:", error);
    return NextResponse.json(
      { error: "Failed to update event status" },
      { status: 500 }
    );
  }
}

export async function GET(req: NextRequest) {
  const unauthorized = assertCronAuthorized(req);
  if (unauthorized) return unauthorized;

  try {
    const { total, updated } = await batchUpdateEventStatuses();

    return NextResponse.json({
      success: true,
      total,
      updated,
      message: `Updated ${updated} events`,
    });
  } catch (error) {
    console.error("[EventStatus] Error batch updating event statuses:", error);
    return NextResponse.json(
      { error: "Failed to batch update event statuses" },
      { status: 500 }
    );
  }
}
