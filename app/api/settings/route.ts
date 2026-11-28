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
          "Cache-Control": "public, s-maxage=300, stale-while-revalidate=3600",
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
