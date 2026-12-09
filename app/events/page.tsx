import Link from "next/link";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/get-current-user";
import { EventsViewSwitcher } from "@/components/events/EventsViewSwitcher";
import { Sparkles } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function EventsPage() {
  const [user, upcomingEvents, recentCompletedEvents] = await Promise.all([
    getCurrentUser(),
    db.event.findMany({
      where: {
        status: { in: ["UPCOMING", "ONGOING"] },
      },
      include: {
        creator: { select: { id: true, name: true, avatarUrl: true } },
        _count: { select: { attendances: { where: { status: "CONFIRMED" } } } },
      },
      orderBy: { date: "asc" },
      take: 100,
    }),
    db.event.findMany({
      where: { status: "COMPLETED" },
      select: {
        id: true,
        title: true,
        city: true,
        type: true,
        date: true,
        estimatedCuisine: true,
        estimatedSpend: true,
        _count: { select: { attendances: { where: { status: "CONFIRMED" } } } },
      },
      orderBy: { date: "desc" },
      take: 6,
    }),
  ]);

  // Never leak unrevealed addresses or coordinates to the list page
  const now = new Date();
  const nowMs = now.getTime();
  const safeUpcomingEvents = upcomingEvents.map((ev) => {
    const canShowLocation =
      Boolean(user) &&
      (ev.creatorId === user?.id ||
        user?.role === "ADMIN" ||
        nowMs >= ev.date.getTime() - 24 * 60 * 60 * 1000);
    return {
      id: ev.id,
      title: ev.title,
      type: ev.type,
      city: ev.city,
      latitude: canShowLocation ? ev.latitude : null,
      longitude: canShowLocation ? ev.longitude : null,
      address: canShowLocation ? ev.address : null,
      date: ev.date.toISOString(),
      imageUrl: ev.imageUrl,
      maxAttendees: ev.maxAttendees,
      priceAmount: ev.priceAmount,
      estimatedSpend: ev.estimatedSpend,
      status: ev.status,
      creator: ev.creator,
      _count: ev._count,
    };
  });

  const userCity = user?.city || "";

  return (
    <div className="page-shell">
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8 lg:py-12">
        <div className="mx-auto mb-10 max-w-3xl text-center">
          <div className="mb-4 inline-flex items-center gap-2 rounded-full bg-[#fff0ef] px-3 py-1.5 text-xs font-semibold text-[#ff2442]">
            <Sparkles className="h-3.5 w-3.5" />
            本周开放预订 · 公开浏览
          </div>
          <h1 className="font-editorial text-3xl font-semibold tracking-tight text-[#271f1d] sm:text-5xl">
            选一桌喜欢的周四晚餐
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-[15px] leading-7 text-[#8b736c] sm:text-[16px]">
            无需提前登录即可查看全部开放席位、预算与口味标签。报名费（有券可免）与可退出席押金均不含餐费，到店餐费现场 AA，开餐前 24 小时向已确认席位者揭晓神秘餐厅。
          </p>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-3 text-xs">
            <Link
              href="/pricing"
              className="font-medium text-[#ff2442] underline-offset-4 hover:underline"
            >
              查看完整收费与押金退还规则 →
            </Link>
            {!user && (
              <Link
                href="/register"
                className="rounded-full border border-[#e7d8d0] bg-white px-3.5 py-1.5 font-medium text-[#4b3a35] transition hover:border-[#ff2442]/40 hover:text-[#ff2442]"
              >
                手机号 10 秒加入领取新人抵扣券
              </Link>
            )}
          </div>
        </div>

        <EventsViewSwitcher
          events={safeUpcomingEvents}
          userCity={userCity}
          currentUserId={user?.id}
        />

        {recentCompletedEvents.length > 0 && (
          <section className="mt-16 border-t border-[#efe2db] pt-12">
            <div className="mb-6 flex items-end justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#ff2442]">
                  Past Tables
                </p>
                <h2 className="font-editorial mt-1.5 text-2xl font-semibold text-[#271f1d]">
                  往期已成行餐桌
                </h2>
              </div>
              <span className="text-xs text-[#9d8580]">真实同城小桌记录</span>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {recentCompletedEvents.map((ev) => {
                const dateLabel = new Intl.DateTimeFormat("zh-CN", {
                  month: "long",
                  day: "numeric",
                  weekday: "short",
                  timeZone: "Asia/Shanghai",
                }).format(ev.date);
                return (
                  <Link
                    key={ev.id}
                    href={`/events/${ev.id}`}
                    className="group rounded-2xl border border-[#ece0d9] bg-white p-5 transition hover:-translate-y-0.5 hover:border-[#dfc8be] hover:shadow-sm"
                  >
                    <div className="flex items-center justify-between text-xs text-[#9d8580]">
                      <span className="rounded-full bg-[#fff5f3] px-2.5 py-0.5 font-medium text-[#ff2442]">
                        {ev.city} · 已结束
                      </span>
                      <span>{dateLabel}</span>
                    </div>
                    <h3 className="mt-3 line-clamp-1 font-semibold text-[#271f1d] transition group-hover:text-[#ff2442]">
                      {ev.title}
                    </h3>
                    <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs text-[#8b736c]">
                      <span>{ev._count.attendances} 人赴约</span>
                      {ev.estimatedCuisine && <span>· {ev.estimatedCuisine}</span>}
                      {ev.estimatedSpend && <span>· {ev.estimatedSpend}</span>}
                    </div>
                  </Link>
                );
              })}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
