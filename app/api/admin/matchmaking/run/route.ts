import { db } from "@/lib/db";
import { selectBalancedGroup, calculateActivityScore, buildAnswerMap } from "@/lib/matching";
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/api-helpers";
import { sendAlert } from "@/lib/alert";

export async function POST(req: NextRequest) {
  try {
    const auth = await requireAdmin();
    if (auth.error) return auth.error;
    const adminUserId = auth.userId;

    const { poolEventId } = await req.json();

    if (!poolEventId) {
      return NextResponse.json({ error: "缺少 Pool Event ID" }, { status: 400 });
    }

    // Atomically lock the pool event by transitioning UPCOMING -> ONGOING so concurrent runs cannot duplicate tables
    const claimed = await db.event.updateMany({
      where: { id: poolEventId, type: "POOL", status: "UPCOMING" },
      data: { status: "ONGOING" },
    });

    if (claimed.count !== 1) {
      return NextResponse.json({ error: "等候池不存在或已在处理中" }, { status: 409 });
    }

    const poolEvent = await db.event.findUnique({
      where: { id: poolEventId },
      include: {
        attendances: {
          where: { status: "CONFIRMED" },
          include: {
            user: {
              select: {
                id: true,
                ageGroup: true,
                gender: true,
                relationshipGoal: true,
                smokingHabit: true,
                drinkingHabit: true,
                wantsChildren: true,
                interests: { select: { interest: { select: { id: true, name: true } } } },
                answers: { select: { questionId: true, answer: true } },
              },
            },
          },
        },
      },
    });

    if (!poolEvent) {
      return NextResponse.json({ error: "找不到有效的等候池活动" }, { status: 404 });
    }

    const attendees = poolEvent.attendances;
    if (attendees.length === 0) {
      // Restore pool status if empty
      await db.event.update({
        where: { id: poolEventId },
        data: { status: "UPCOMING" },
      });
      return NextResponse.json({ error: "等候池中没有确认的报名者" }, { status: 400 });
    }

    let pool = attendees.map((a) => ({
      id: a.user.id,
      ageGroup: a.user.ageGroup,
      gender: a.user.gender,
      relationshipGoal: a.user.relationshipGoal,
      smokingHabit: a.user.smokingHabit,
      drinkingHabit: a.user.drinkingHabit,
      wantsChildren: a.user.wantsChildren,
      interests: a.user.interests,
      answers: a.user.answers,
      score: 50,
    }));

    const tables: Array<Array<{ id: string }>> = [];
    const TABLE_SIZE = 6;
    const MIN_TABLE_SIZE = 4;

    while (pool.length > 0) {
      if (pool.length < MIN_TABLE_SIZE && tables.length > 0) {
        tables.push([...pool]);
        break;
      }

      const seed = pool[0];
      const others = pool.slice(1);
      const seedAnswerMap = buildAnswerMap(seed.answers);

      const scoredOthers = others.map((candidate) => ({
        ...candidate,
        score: calculateActivityScore(seed, candidate, "吃饭", seedAnswerMap),
      }));

      const selectedOthers = selectBalancedGroup(seed, scoredOthers, TABLE_SIZE, MIN_TABLE_SIZE);
      const currentTable = [seed, ...selectedOthers];
      tables.push(currentTable);

      const selectedIds = new Set(currentTable.map((c) => c.id));
      pool = pool.filter((c) => !selectedIds.has(c.id));
    }

    let tablesCreated = 0;

    await db.$transaction(async (tx) => {
      for (let i = 0; i < tables.length; i++) {
        const tableGroup = tables[i];

        const match = await tx.match.create({
          data: {
            status: "CONFIRMED",
            city: poolEvent.city,
            ageGroup: "MIXED",
            expiresAt: new Date(poolEvent.date.getTime() + 24 * 60 * 60 * 1000),
            members: {
              create: tableGroup.map((c) => ({
                userId: c.id,
                confirmed: true,
              })),
            },
          },
        });

        const dinnerEvent = await tx.event.create({
          data: {
            title: `聚餐分桌 #${i + 1}`,
            type: "饭局",
            city: poolEvent.city,
            date: poolEvent.date,
            maxAttendees: TABLE_SIZE,
            priceAmount: 0,
            status: "UPCOMING",
            creatorId: adminUserId,
            matchId: match.id,
            address: "",
            description: "算法分配的专属餐桌。具体的餐厅信息会在活动开始前 24 小时准时揭晓！",
          },
        });

        await tx.eventAttendance.createMany({
          data: tableGroup.map((c) => ({
            eventId: dinnerEvent.id,
            userId: c.id,
            status: "CONFIRMED",
          })),
        });

        tablesCreated++;
      }

      await tx.eventAttendance.deleteMany({
        where: { eventId: poolEventId },
      });

      await tx.event.update({
        where: { id: poolEventId },
        data: { status: "COMPLETED" },
      });
    }, { timeout: 20000 });

    return NextResponse.json({ success: true, tablesCreated });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Unknown Error";
    console.error("Matchmaking run error:", error);
    await sendAlert("分桌匹配算法运行失败", message);
    return NextResponse.json(
      { error: "算法运行失败" },
      { status: 500 }
    );
  }
}
