import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { assertCronAuthorized } from "@/lib/cron-auth";
import { sendEventRevealEmail, sendEventReminderEmail } from "@/lib/email";

export const dynamic = "force-dynamic";

async function sendInChunks<T>(items: T[], chunkSize: number, worker: (item: T) => Promise<void>) {
  for (let i = 0; i < items.length; i += chunkSize) {
    const chunk = items.slice(i, i + chunkSize);
    await Promise.all(chunk.map(worker));
  }
}

export async function GET(request: Request) {
  const unauthorized = assertCronAuthorized(request);
  if (unauthorized) return unauthorized;

  try {
    const now = new Date();
    const appUrl = (process.env.NEXTAUTH_URL || "https://meal-meet.com").replace(/\/$/, "");
    const in24Hours = new Date(now.getTime() + 24 * 60 * 60 * 1000);
    const in3Hours = new Date(now.getTime() + 3 * 60 * 60 * 1000);

    const [eventsToReveal, eventsToRemind] = await Promise.all([
      db.event.findMany({
        where: {
          status: "UPCOMING",
          notified24h: false,
          date: { lte: in24Hours, gt: now },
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
      }),
      db.event.findMany({
        where: {
          status: "UPCOMING",
          notified3h: false,
          date: { lte: in3Hours, gt: now },
        },
        select: {
          id: true,
          title: true,
          attendances: {
            where: { status: "CONFIRMED" },
            select: { user: { select: { email: true, name: true } } },
          },
        },
      }),
    ]);

    // Atomically claim events before sending to avoid duplicate emails on overlapping cron runs
    const claimedRevealEvents: typeof eventsToReveal = [];
    for (const ev of eventsToReveal) {
      const claimed = await db.event.updateMany({
        where: { id: ev.id, notified24h: false },
        data: { notified24h: true },
      });
      if (claimed.count === 1) {
        claimedRevealEvents.push(ev);
      }
    }

    const claimedRemindEvents: typeof eventsToRemind = [];
    for (const ev of eventsToRemind) {
      const claimed = await db.event.updateMany({
        where: { id: ev.id, notified3h: false },
        data: { notified3h: true },
      });
      if (claimed.count === 1) {
        claimedRemindEvents.push(ev);
      }
    }

    const revealJobs = claimedRevealEvents.flatMap((event) =>
      event.attendances
        .filter((att): att is typeof att & { user: { email: string } } => Boolean(att.user.email))
        .map((att) => ({
          email: att.user.email,
          name: att.user.name,
          title: event.title,
          location: event.address || event.city,
          url: `${appUrl}/events/${event.id}`,
        }))
    );

    const remindJobs = claimedRemindEvents.flatMap((event) =>
      event.attendances
        .filter((att): att is typeof att & { user: { email: string } } => Boolean(att.user.email))
        .map((att) => ({
          email: att.user.email,
          name: att.user.name,
          title: event.title,
          url: `${appUrl}/events/${event.id}`,
        }))
    );

    await sendInChunks(revealJobs, 5, (job) =>
      sendEventRevealEmail(job.email, job.name, job.title, job.location, job.url)
    );
    await sendInChunks(remindJobs, 5, (job) =>
      sendEventReminderEmail(job.email, job.name, job.title, job.url)
    );

    return NextResponse.json({
      success: true,
      revealedEvents: claimedRevealEvents.length,
      remindedEvents: claimedRemindEvents.length,
    });
  } catch (error) {
    console.error("Error in notify-events cron:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
