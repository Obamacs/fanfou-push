import { NextRequest, NextResponse } from "next/server";
import { requireAdminOrOpsKey } from "@/lib/api-helpers";
import { buildAmapNavigationUrl, resolveAmapLocation } from "@/lib/amap";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const authResult = await requireAdminOrOpsKey(req);
    if (authResult.error) return authResult.error;

    const { searchParams } = new URL(req.url);
    const query = searchParams.get("q")?.trim();
    const city = searchParams.get("city")?.trim() || undefined;

    if (!query || query.length > 200) {
      return NextResponse.json(
        { error: "请提供有效的地点名称（1-200 字）" },
        { status: 400 }
      );
    }

    const resolved = await resolveAmapLocation(query, city);
    if (!resolved) {
      return NextResponse.json(
        { error: "未在高德地图中找到该地点，请尝试补充城市或街道名称" },
        { status: 404 }
      );
    }

    return NextResponse.json({
      location: {
        ...resolved,
        navigationUrl: buildAmapNavigationUrl({
          longitude: resolved.longitude,
          latitude: resolved.latitude,
          name: resolved.name,
        }),
      },
    });
  } catch (error) {
    console.error("[AMap Resolve] Error:", error);
    return NextResponse.json({ error: "高德地图解析失败" }, { status: 500 });
  }
}
