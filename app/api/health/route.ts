import { NextResponse } from "next/server";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  const timestamp = new Date().toISOString();

  try {
    await db.$queryRaw`SELECT 1`;
    return NextResponse.json({ status: "ok", timestamp }, { status: 200 });
  } catch (error: unknown) {
    console.error("Health probe database error:", error);
    return NextResponse.json({ status: "error", timestamp }, { status: 503 });
  }
}
