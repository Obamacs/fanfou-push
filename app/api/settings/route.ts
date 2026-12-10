import { NextResponse } from "next/server";
import { getCachedRuntimeSettings } from "@/lib/cached-queries";

export async function GET() {
  try {
    const settings = await getCachedRuntimeSettings();
    return NextResponse.json(
      {
        wechatQRCodeUrl: settings.wechatQRCodeUrl || "",
        alipayQRCodeUrl: settings.alipayQRCodeUrl || "",
      },
      {
        headers: {
          "Cache-Control": "public, s-maxage=30, stale-while-revalidate=120",
        },
      }
    );
  } catch (error) {
    console.error("Failed to fetch public settings:", error);
    return NextResponse.json({
      wechatQRCodeUrl: "",
      alipayQRCodeUrl: "",
    });
  }
}
