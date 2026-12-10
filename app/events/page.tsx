import Link from "next/link";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/get-current-user";
import { EventsViewSwitcher } from "@/components/events/EventsViewSwitcher";
import { getServerLocale } from "@/lib/i18n/server";
import {
  formatEventDateLabel,
  localizeCity,
  localizeDiningTag,
} from "@/lib/i18n/config";
import { getAddressRevealHours, parseActivityMeta } from "@/lib/activity-types";
import { Sparkles } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function EventsPage() {
  const [locale, user, upcomingEvents, recentCompletedEvents] = await Promise.all([
    getServerLocale(),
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
        titleEn: true,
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

  const isEn = locale === "en";
  const now = new Date();
  const nowMs = now.getTime();

  const safeUpcomingEvents = upcomingEvents.map((ev) => {
    const meta = parseActivityMeta(ev.activityMeta);
    const revealHours = getAddressRevealHours(ev.type, meta);
    const canShowLocation =
      revealHours === 0 ||
      (Boolean(user) &&
        (ev.creatorId === user?.id ||
          user?.role === "ADMIN" ||
          nowMs >= ev.date.getTime() - revealHours * 60 * 60 * 1000));
    return {
      id: ev.id,
      title: ev.title,
      titleEn: ev.titleEn,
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
      activityMeta: ev.activityMeta,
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
            {isEn ? "Open for Booking · Public Preview" : "本周开放预订 · 公开浏览"}
          </div>
          <h1 className="font-editorial text-3xl font-semibold tracking-tight text-[#271f1d] sm:text-5xl">
            {isEn
              ? "Pick a Table, English Corner or Outdoor Meetup"
              : "选一场喜欢的同城聚会"}
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-[15px] leading-7 text-[#8b736c] sm:text-[16px]">
            {isEn
              ? "Browse all open blind dinners, English Corners, and outdoor camping & running sessions before signing up. Booking fees (waivable with coupon) and refundable deposits never include on-site food/drink AA."
              : "无需提前登录即可查看全部盲盒晚餐、英语角、户外露营与城市跑步席位。报名费（有券可免）与可退出席押金均不含现场餐费 AA，盲盒晚餐开餐前 24 小时揭晓神秘餐厅。"}
          </p>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-3 text-xs">
            <Link
              href="/pricing"
              className="font-medium text-[#ff2442] underline-offset-4 hover:underline"
            >
              {isEn
                ? "View transparent 3-part pricing & refund rules →"
                : "查看完整收费与押金退还规则 →"}
            </Link>
            {!user && (
              <Link
                href="/register"
                className="rounded-full border border-[#e7d8d0] bg-white px-3.5 py-1.5 font-medium text-[#4b3a35] transition hover:border-[#ff2442]/40 hover:text-[#ff2442]"
              >
                {isEn
                  ? "Sign up in 10s for a welcome coupon"
                  : "手机号 10 秒加入领取新人抵扣券"}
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
                  {isEn ? "Past Gatherings" : "往期已成行餐桌"}
                </h2>
              </div>
              <span className="text-xs text-[#9d8580]">
                {isEn ? "Real community memories" : "真实同城小桌记录"}
              </span>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {recentCompletedEvents.map((ev) => (
                <Link
                  key={ev.id}
                  href={`/events/${ev.id}`}
                  className="group rounded-2xl border border-[#ece0d9] bg-white p-5 transition hover:-translate-y-0.5 hover:border-[#dfc8be] hover:shadow-sm"
                >
                  <div className="flex items-center justify-between text-xs text-[#9d8580]">
                    <span className="rounded-full bg-[#fff5f3] px-2.5 py-0.5 font-medium text-[#ff2442]">
                      {localizeCity(ev.city, locale)} · {isEn ? "Completed" : "已结束"}
                    </span>
                    <span>{formatEventDateLabel(ev.date, locale)}</span>
                  </div>
                  <h3 className="mt-3 line-clamp-1 font-semibold text-[#271f1d] transition group-hover:text-[#ff2442]">
                    {isEn ? ev.titleEn || ev.title : ev.title}
                  </h3>
                  <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs text-[#8b736c]">
                    <span>
                      {isEn
                        ? `${ev._count.attendances} attended`
                        : `${ev._count.attendances} 人赴约`}
                    </span>
                    {ev.estimatedCuisine && (
                      <span>· {localizeDiningTag(ev.estimatedCuisine, locale)}</span>
                    )}
                    {ev.estimatedSpend && (
                      <span>· {localizeDiningTag(ev.estimatedSpend, locale)}</span>
                    )}
                  </div>
                </Link>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
