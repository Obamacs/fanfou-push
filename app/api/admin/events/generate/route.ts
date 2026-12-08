import { db } from "@/lib/db";
import { requireAdminOrOpsKey } from "@/lib/api-helpers";
import { logAdminAction } from "@/lib/admin-audit";
import { CITIES } from "@/lib/constants";
import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";

const OPERATING_CITIES = CITIES.slice(0, 7); // ["长沙", "北京", "上海", "广州", "深圳", "成都", "杭州"]

/**
 * Compute next Thursday 20:00 Asia/Shanghai (UTC+8, which is 12:00:00 UTC).
 */
function getNextThursdayShanghai2000(): Date {
  const CST_OFFSET_MS = 8 * 60 * 60 * 1000;
  const nowCst = new Date(Date.now() + CST_OFFSET_MS);
  const dayOfWeek = nowCst.getUTCDay(); // 0=Sun ... 4=Thu
  const hourCst = nowCst.getUTCHours();

  let daysUntilThursday = (4 - dayOfWeek + 7) % 7;
  if (daysUntilThursday === 0 && hourCst >= 20) {
    daysUntilThursday = 7;
  }

  // Target 20:00 CST = 12:00 UTC on that calendar date in CST
  return new Date(
    Date.UTC(
      nowCst.getUTCFullYear(),
      nowCst.getUTCMonth(),
      nowCst.getUTCDate() + daysUntilThursday,
      12,
      0,
      0,
      0
    )
  );
}

export async function POST(req: NextRequest) {
  try {
    const authResult = await requireAdminOrOpsKey(req);
    if (authResult.error) return authResult.error;

    let body: { cities?: string[]; dryRun?: boolean } = {};
    try {
      const text = await req.text();
      if (text.trim()) {
        body = JSON.parse(text);
      }
    } catch {
      return NextResponse.json({ error: "请求体 JSON 格式无效" }, { status: 400 });
    }

    const dryRun = Boolean(body.dryRun);
    const targetCities =
      Array.isArray(body.cities) && body.cities.length > 0
        ? body.cities.filter((c): c is string => typeof c === "string" && c.trim().length > 0)
        : [...OPERATING_CITIES];

    const nextThursday = getNextThursdayShanghai2000();

    const existingPools = await db.event.findMany({
      where: {
        type: "POOL",
        city: { in: targetCities },
        date: nextThursday,
      },
      select: { city: true },
    });

    const existingCitySet = new Set(existingPools.map((e) => e.city));
    const missingCities = targetCities.filter((c) => !existingCitySet.has(c));

    if (dryRun) {
      return NextResponse.json({
        dryRun: true,
        date: nextThursday,
        existingCities: Array.from(existingCitySet),
        citiesToCreate: missingCities,
      });
    }

    if (missingCities.length > 0) {
      await db.event.createMany({
        data: missingCities.map((city) => ({
          title: `${city} 周四盲盒晚餐等候池`,
          type: "POOL",
          city,
          date: nextThursday,
          maxAttendees: 10000,
          priceAmount: 99,
          status: "UPCOMING",
          creatorId: authResult.userId,
          description:
            "报名加入本周四的盲盒晚餐。周三晚我们将为你精准匹配 5 位陌生人，并在周四揭晓神秘餐厅！",
        })),
      });

      await logAdminAction({
        adminId: authResult.userId,
        action: "EVENT_POOL_GENERATE",
        targetType: "Event",
        payload: {
          date: nextThursday.toISOString(),
          cities: missingCities,
          actor: authResult.actor,
        },
      });

      revalidatePath("/events");
    }

    return NextResponse.json({
      success: true,
      message: `成功生成了 ${missingCities.length} 个城市的等候池`,
      date: nextThursday,
      citiesCreated: missingCities,
    });
  } catch (error) {
    console.error("Generate pool events error:", error);
    return NextResponse.json(
      { error: "生成失败" },
      { status: 500 }
    );
  }
}
