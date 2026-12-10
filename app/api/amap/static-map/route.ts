import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/get-current-user";
import { buildAmapStaticMapUrl, getCachedAmapLocation } from "@/lib/amap";
import { getAddressRevealHours, parseActivityMeta } from "@/lib/activity-types";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const eventId = searchParams.get("eventId")?.trim();
    const zoomRaw = Number(searchParams.get("zoom") ?? "16");
    const zoom = Number.isFinite(zoomRaw)
      ? Math.min(18, Math.max(12, Math.round(zoomRaw)))
      : 16;

    const currentUser = await getCurrentUser();
    const isAdmin = currentUser?.role === "ADMIN";

    let longitude: number | null = null;
    let latitude: number | null = null;

    if (eventId) {
      const event = await db.event.findUnique({
        where: { id: eventId },
        select: {
          id: true,
          type: true,
          city: true,
          address: true,
          latitude: true,
          longitude: true,
          date: true,
          creatorId: true,
          activityMeta: true,
          attendances: currentUser
            ? {
                where: { userId: currentUser.id, status: "CONFIRMED" },
                select: { status: true },
              }
            : false,
        },
      });

      if (!event) {
        return NextResponse.json({ error: "活动不存在" }, { status: 404 });
      }

      const meta = parseActivityMeta(event.activityMeta);
      const revealHours = getAddressRevealHours(event.type, meta);
      const isCreator = Boolean(currentUser && currentUser.id === event.creatorId);
      const isConfirmedAttendee =
        Array.isArray(event.attendances) && event.attendances.length > 0;
      const revealTimeMs = event.date.getTime() - revealHours * 60 * 60 * 1000;
      const isPublicMeetingPoint = revealHours === 0;
      const canViewMap =
        isPublicMeetingPoint ||
        (Boolean(currentUser) &&
          (isCreator || isAdmin || (isConfirmedAttendee && Date.now() >= revealTimeMs)));

      if (!canViewMap) {
        return NextResponse.json(
          { error: "餐厅地址将在开餐前 24 小时向已确认报名者揭晓" },
          { status: 403 }
        );
      }

      if (
        typeof event.longitude === "number" &&
        typeof event.latitude === "number"
      ) {
        longitude = event.longitude;
        latitude = event.latitude;
      } else if (event.address) {
        const resolved = await getCachedAmapLocation(event.address, event.city);
        if (resolved) {
          longitude = resolved.longitude;
          latitude = resolved.latitude;
        }
      }
    } else if (isAdmin) {
      const lngParam = Number(searchParams.get("lng"));
      const latParam = Number(searchParams.get("lat"));
      if (Number.isFinite(lngParam) && Number.isFinite(latParam)) {
        longitude = lngParam;
        latitude = latParam;
      }
    } else {
      return NextResponse.json({ error: "缺少有效参数" }, { status: 400 });
    }

    if (longitude === null || latitude === null) {
      return NextResponse.json({ error: "暂无可定位坐标" }, { status: 404 });
    }

    const amapUrl = buildAmapStaticMapUrl({
      longitude,
      latitude,
      zoom,
      width: 750,
      height: 420,
    });

    if (!amapUrl) {
      return NextResponse.json(
        { error: "高德地图 API 未配置" },
        { status: 503 }
      );
    }

    const upstream = await fetch(amapUrl, {
      signal: AbortSignal.timeout(10000),
      cache: "no-store",
    });

    if (!upstream.ok) {
      return NextResponse.json(
        { error: "高德地图加载失败" },
        { status: 502 }
      );
    }

    const contentType = upstream.headers.get("content-type") || "image/png";
    if (!contentType.startsWith("image/")) {
      return NextResponse.json(
        { error: "高德地图返回异常" },
        { status: 502 }
      );
    }

    const buffer = await upstream.arrayBuffer();
    return new NextResponse(buffer, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "private, max-age=600",
      },
    });
  } catch (error) {
    console.error("[AMap Static Map] Error:", error);
    return NextResponse.json({ error: "地图服务暂时不可用" }, { status: 500 });
  }
}
