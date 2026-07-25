import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { sendEventRevealEmail, sendEventReminderEmail } from "@/lib/email";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  // Check authorization header. Fail closed: an unset CRON_SECRET must not
  // leave this route open to the public.
  if (!process.env.CRON_SECRET) {
    console.error("CRON_SECRET is not configured; refusing request");
    return NextResponse.json({ error: "Not configured" }, { status: 500 });
  }
  const authHeader = request.headers.get("authorization");
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const now = new Date();
    const appUrl = process.env.NEXTAUTH_URL || "https://meal-meet.com";
    
    // 1. Process 24h Reveals
    const in24Hours = new Date(now.getTime() + 24 * 60 * 60 * 1000);
    const eventsToReveal = await db.event.findMany({
      where: {
        status: "UPCOMING",
        notified24h: false,
        date: {
          lte: in24Hours,
          gt: now, // still in the future
        },
      },
      select: {
        id: true,
        title: true,
        address: true,
        city: true,
        attendances: {
          where: { status: "CONFIRMED" },
          select: { user: { select: { email: true, name: true } } },
        },
      },
    });

    await Promise.all(
      eventsToReveal.flatMap((event) =>
        event.attendances.map((att) =>
          sendEventRevealEmail(
            att.user.email,
            att.user.name,
            event.title,
            event.address || event.city,
            `${appUrl}/events/${event.id}`
          )
        )
      )
    );

    if (eventsToReveal.length > 0) {
      await db.event.updateMany({
        where: { id: { in: eventsToReveal.map((e) => e.id) } },
        data: { notified24h: true },
      });
    }

    // 2. Process 3h Reminders
    const in3Hours = new Date(now.getTime() + 3 * 60 * 60 * 1000);
    const eventsToRemind = await db.event.findMany({
      where: {
        status: "UPCOMING",
        notified3h: false,
        date: {
          lte: in3Hours,
          gt: now, // still in the future
        },
      },
      select: {
        id: true,
        title: true,
        attendances: {
          where: { status: "CONFIRMED" },
          select: { user: { select: { email: true, name: true } } },
        },
      },
    });

    await Promise.all(
      eventsToRemind.flatMap((event) =>
        event.attendances.map((att) =>
          sendEventReminderEmail(
            att.user.email,
            att.user.name,
            event.title,
            `${appUrl}/events/${event.id}`
          )
        )
      )
    );

    if (eventsToRemind.length > 0) {
      await db.event.updateMany({
        where: { id: { in: eventsToRemind.map((e) => e.id) } },
        data: { notified3h: true },
      });
    }

    return NextResponse.json({
      success: true,
      revealedEvents: eventsToReveal.length,
      remindedEvents: eventsToRemind.length,
    });
  } catch (error) {
    console.error("Error in notify-events cron:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
