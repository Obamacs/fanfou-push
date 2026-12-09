import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";

export async function GET() {
  try {
    const session = await auth();

    if (!session?.user?.id) {
      return NextResponse.json({ error: "未授权" }, { status: 401 });
    }

    const userId = session.user.id;

    // 1. Get unique partners using two lightweight DB groupBy operations
    const [sentGroups, receivedGroups] = await Promise.all([
      db.directMessage.groupBy({
        by: ["receiverId"],
        where: { senderId: userId },
      }),
      db.directMessage.groupBy({
        by: ["senderId"],
        where: { receiverId: userId },
      }),
    ]);

    const partnerIds = Array.from(
      new Set([
        ...sentGroups.map((p) => p.receiverId),
        ...receivedGroups.map((p) => p.senderId),
      ])
    );

    if (partnerIds.length === 0) {
      return NextResponse.json({ conversations: [] });
    }

    // 2. Batch-fetch partner profiles, unread counts (grouped), and the last
    // message per partner — 3 queries total instead of 3 per partner.
    const [partners, unreadGroups, lastMessages] = await Promise.all([
      db.user.findMany({
        where: { id: { in: partnerIds }, isActive: true, isBanned: false },
        select: { id: true, name: true, avatarUrl: true },
      }),
      db.directMessage.groupBy({
        by: ["senderId"],
        where: { senderId: { in: partnerIds }, receiverId: userId, isRead: false },
        _count: { _all: true },
      }),
      db.$queryRaw<{ partnerId: string; content: string; createdAt: Date }[]>(
        Prisma.sql`
          SELECT DISTINCT ON (partner_id) partner_id AS "partnerId", content, "createdAt"
          FROM (
            SELECT
              CASE WHEN "senderId" = ${userId} THEN "receiverId" ELSE "senderId" END AS partner_id,
              content,
              "createdAt"
            FROM "DirectMessage"
            WHERE ("senderId" = ${userId} AND "receiverId" IN (${Prisma.join(partnerIds)}))
               OR ("receiverId" = ${userId} AND "senderId" IN (${Prisma.join(partnerIds)}))
          ) sub
          ORDER BY partner_id, "createdAt" DESC
        `
      ),
    ]);

    const partnerById = new Map(partners.map((p) => [p.id, p]));
    const unreadByPartner = new Map(unreadGroups.map((g) => [g.senderId, g._count._all]));
    const lastMessageByPartner = new Map(lastMessages.map((m) => [m.partnerId, m]));

    const result = partnerIds.flatMap((partnerId) => {
      const partner = partnerById.get(partnerId);
      const lastMsg = lastMessageByPartner.get(partnerId);

      // Hide conversations that cannot be opened under current safety rules.
      if (!partner || !lastMsg) return [];

      return [{
        partnerId,
        partnerName: partner.name || "未知用户",
        partnerAvatar: partner.avatarUrl || null,
        lastMessage: lastMsg.content,
        lastMessageTime: lastMsg.createdAt,
        unreadCount: unreadByPartner.get(partnerId) || 0,
      }];
    });

    // 3. Sort by latest message time
    result.sort(
      (a, b) => b.lastMessageTime.getTime() - a.lastMessageTime.getTime()
    );

    return NextResponse.json({ conversations: result });
  } catch (error) {
    console.error("Conversations fetch error:", error);
    return NextResponse.json(
      { error: "获取对话列表失败" },
      { status: 500 }
    );
  }
}
