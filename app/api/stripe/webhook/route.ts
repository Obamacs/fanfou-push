import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { stripe } from "@/lib/stripe";
import type Stripe from "stripe";
import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { sendAlert } from "@/lib/alert";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  let webhookEventId: string | null = null;

  try {
    const sig = req.headers.get("stripe-signature");

    if (!sig) {
      return NextResponse.json(
        { error: "Missing stripe-signature header" },
        { status: 400 }
      );
    }

    const body = Buffer.from(await req.arrayBuffer());

    const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
    if (!webhookSecret) {
      console.error("STRIPE_WEBHOOK_SECRET not configured");
      return NextResponse.json(
        { error: "Webhook not configured" },
        { status: 500 }
      );
    }

    let event: Stripe.Event;
    try {
      event = stripe.webhooks.constructEvent(body, sig, webhookSecret);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Unknown Error";
      console.error("Webhook signature verification failed:", err);
      await sendAlert("Stripe 支付回调签名验证失败", message);
      return NextResponse.json(
        { error: "Invalid signature" },
        { status: 400 }
      );
    }

    const existingWebhook = await db.webhookEvent.findUnique({
      where: {
        provider_eventId: {
          provider: "stripe",
          eventId: event.id,
        },
      },
    });

    if (existingWebhook) {
      if (existingWebhook.status === "COMPLETED") {
        return NextResponse.json({ received: true });
      }
      if (existingWebhook.status === "PROCESSING") {
        return NextResponse.json({ message: "Processing" }, { status: 202 });
      }
    }

    const payloadJson = JSON.parse(JSON.stringify(event.data)) as Prisma.InputJsonValue;

    const webhookRecord = await db.webhookEvent.upsert({
      where: {
        provider_eventId: {
          provider: "stripe",
          eventId: event.id,
        },
      },
      create: {
        provider: "stripe",
        eventId: event.id,
        eventType: event.type,
        status: "PROCESSING",
        payload: payloadJson,
      },
      update: {
        status: "PROCESSING",
        updatedAt: new Date(),
      },
    });

    webhookEventId = webhookRecord.id;

    if (event.type === "checkout.session.completed") {
      const session = event.data.object as Stripe.Checkout.Session;

      if (session.payment_status !== "paid") {
        await db.webhookEvent.update({
          where: { id: webhookEventId },
          data: { status: "COMPLETED", processedAt: new Date() },
        });
        return NextResponse.json({ received: true });
      }

      const eventId = session.metadata?.eventId;
      const userId = session.metadata?.userId;

      if (!eventId || !userId) {
        await db.webhookEvent.update({
          where: { id: webhookEventId },
          data: {
            status: "FAILED",
            error: "Missing eventId or userId in metadata",
          },
        });
        await sendAlert("Stripe 支付回调元数据丢失", `无法关联订单 (Session ID: ${session.id})`);
        return NextResponse.json({ error: "Missing metadata" }, { status: 400 });
      }

      await db.$transaction(async (tx) => {
        await tx.eventAttendance.upsert({
          where: {
            eventId_userId: { eventId, userId },
          },
          create: {
            eventId,
            userId,
            status: "CONFIRMED",
            paidAt: new Date(session.created * 1000),
            paymentId: typeof session.payment_intent === "string" ? session.payment_intent : session.id,
          },
          update: {
            status: "CONFIRMED",
            paidAt: new Date(session.created * 1000),
            paymentId: typeof session.payment_intent === "string" ? session.payment_intent : session.id,
          },
        });

        await tx.webhookEvent.update({
          where: { id: webhookEventId! },
          data: {
            status: "COMPLETED",
            processedAt: new Date(),
          },
        });
      });

      revalidatePath(`/events/${eventId}`);
    } else {
      await db.webhookEvent.update({
        where: { id: webhookEventId },
        data: {
          status: "COMPLETED",
          processedAt: new Date(),
        },
      });
    }

    return NextResponse.json({ received: true });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Unknown error";
    console.error("Webhook error:", error);

    if (webhookEventId) {
      await db.webhookEvent.update({
        where: { id: webhookEventId },
        data: {
          status: "FAILED",
          error: message,
        },
      }).catch((e) => console.error("Failed to update webhook status:", e));
    }

    await sendAlert("Stripe Webhook 处理崩溃", message);
    return NextResponse.json(
      { error: "Webhook processing failed" },
      { status: 500 }
    );
  }
}
