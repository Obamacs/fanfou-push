"use client";

import { useMemo, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { EventCard } from "@/components/events/EventCard";
import { CITIES } from "@/lib/constants";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { localizeCity } from "@/lib/i18n/config";
import { getActivityVertical, type ActivityVertical } from "@/lib/activity-types";
import { Calendar, Map as MapIcon, List, MapPin } from "lucide-react";

const EventsMap = dynamic(
  () => import("@/components/events/EventsMap").then((mod) => mod.EventsMap),
  { ssr: false }
);

interface EventItem {
  id: string;
  title: string;
  titleEn?: string | null;
  type: string;
  city: string;
  latitude?: number | null;
  longitude?: number | null;
  address?: string | null;
  date: Date | string;
  imageUrl?: string | null;
  maxAttendees: number;
  priceAmount: number;
  estimatedSpend?: string | null;
  activityMeta?: unknown;
  status: string;
  creator: { id: string; name: string; avatarUrl?: string | null };
  _count: { attendances: number };
}

interface EventsViewSwitcherProps {
  events: EventItem[];
  userCity: string;
  currentUserId?: string;
}

type CategoryFilter = "ALL" | ActivityVertical;

export function EventsViewSwitcher({
  events,
  userCity,
  currentUserId,
}: EventsViewSwitcherProps) {
  const { locale } = useLocale();
  const isEn = locale === "en";

  const citiesWithEvents = useMemo(() => {
    const counts = new Map<string, number>();
    for (const ev of events) {
      counts.set(ev.city, (counts.get(ev.city) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([city, count]) => ({ city, count }));
  }, [events]);

  const userCityHasEvents = Boolean(
    userCity && events.some((ev) => ev.city.includes(userCity))
  );

  const [selectedCity, setSelectedCity] = useState<string>(
    userCityHasEvents ? userCity : "ALL"
  );
  const [selectedCategory, setSelectedCategory] =
    useState<CategoryFilter>("ALL");
  const [viewMode, setViewMode] = useState<"list" | "map">("list");

  const categoryTabs: Array<{
    key: CategoryFilter;
    zh: string;
    en: string;
    icon: string;
  }> = [
    { key: "ALL", zh: "全部场景", en: "All Formats", icon: "✨" },
    { key: "DINING", zh: "盲盒晚餐", en: "Dinner Club", icon: "🍽️" },
    { key: "ENGLISH_CORNER", zh: "英语角", en: "English Corner", icon: "🗣️" },
    { key: "CAMPING", zh: "户外露营", en: "Camping", icon: "⛺" },
    { key: "RUNNING", zh: "城市跑步", en: "City Runs", icon: "🏃" },
  ];

  const filteredEvents = useMemo(() => {
    return events.filter((ev) => {
      if (selectedCity !== "ALL" && !ev.city.includes(selectedCity)) {
        return false;
      }
      if (
        selectedCategory !== "ALL" &&
        getActivityVertical(ev.type) !== selectedCategory
      ) {
        return false;
      }
      return true;
    });
  }, [events, selectedCategory, selectedCity]);

  const hasJsMapKey = Boolean(process.env.NEXT_PUBLIC_AMAP_KEY);
  const hasMappableEvents = useMemo(
    () =>
      hasJsMapKey &&
      filteredEvents.some(
        (ev) => typeof ev.latitude === "number" && typeof ev.longitude === "number"
      ),
    [filteredEvents, hasJsMapKey]
  );

  const effectiveViewMode = hasMappableEvents ? viewMode : "list";

  return (
    <div className="w-full space-y-5">
      {/* Vertical Category Filter Strip (Dinner / English Corner / Camping / Running) */}
      <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-1">
        {categoryTabs.map((tab) => {
          const count =
            tab.key === "ALL"
              ? events.length
              : events.filter((ev) => getActivityVertical(ev.type) === tab.key)
                  .length;
          const active = selectedCategory === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setSelectedCategory(tab.key)}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold transition ${
                active
                  ? "bg-[#ff2442] text-white shadow-sm"
                  : "border border-[#e7d8d0] bg-white text-[#5d4741] hover:border-[#ff2442]/40 hover:text-[#ff2442]"
              }`}
            >
              <span>{tab.icon}</span>
              <span>{isEn ? tab.en : tab.zh}</span>
              {count > 0 && (
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] ${
                    active ? "bg-white/20 text-white" : "bg-[#f6ede8] text-[#755f58]"
                  }`}
                >
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* City Filter Bar + Conditional Map Toggle */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSelectedCity("ALL")}
            className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition ${
              selectedCity === "ALL"
                ? "bg-[#1f1715] text-white shadow-xs"
                : "border border-[#e7d8d0] bg-white text-[#5d4741] hover:border-[#ff2442]/40 hover:text-[#ff2442]"
            }`}
          >
            {isEn ? `All Cities (${events.length})` : `全部城市 (${events.length})`}
          </button>

          {citiesWithEvents.map(({ city, count }) => (
            <button
              key={city}
              type="button"
              onClick={() => setSelectedCity(city)}
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition ${
                selectedCity === city
                  ? "bg-[#1f1715] text-white shadow-xs"
                  : "border border-[#e7d8d0] bg-white text-[#5d4741] hover:border-[#ff2442]/40 hover:text-[#ff2442]"
              }`}
            >
              <MapPin className="h-3 w-3" />
              {localizeCity(city, locale)} ({count})
            </button>
          ))}
        </div>

        {hasMappableEvents && (
          <div className="inline-flex items-center self-end rounded-full border border-[#F0E4E0] bg-[#FFF5F3] p-1 sm:self-auto">
            <button
              type="button"
              onClick={() => setViewMode("list")}
              className={`flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-medium transition-colors ${
                effectiveViewMode === "list"
                  ? "bg-white text-[#FF2442] shadow-sm"
                  : "text-[#B8A099] hover:text-[#2D2420]"
              }`}
            >
              <List className="h-3.5 w-3.5" />
              {isEn ? "List" : "列表"}
            </button>
            <button
              type="button"
              onClick={() => setViewMode("map")}
              className={`flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-medium transition-colors ${
                effectiveViewMode === "map"
                  ? "bg-white text-[#FF2442] shadow-sm"
                  : "text-[#B8A099] hover:text-[#2D2420]"
              }`}
            >
              <MapIcon className="h-3.5 w-3.5" />
              {isEn ? "Map" : "地图"}
            </button>
          </div>
        )}
      </div>

      {/* Notice if user's own city has no upcoming events */}
      {userCity && !userCityHasEvents && events.length > 0 && selectedCity === "ALL" && (
        <div className="rounded-2xl border border-[#f0dfd7] bg-white px-4 py-3 text-xs leading-6 text-[#755f58]">
          {isEn ? (
            <>
              No open meetups in{" "}
              <strong className="text-[#271f1d]">
                {localizeCity(userCity, locale)}
              </strong>{" "}
              yet this week — showing all active cities below.
            </>
          ) : (
            <>
              你当前设置的城市「<strong className="text-[#271f1d]">{userCity}</strong>」本周暂未开桌，以下为你展示全国其他城市正在开放报名的活动。
            </>
          )}
        </div>
      )}

      {filteredEvents.length > 0 ? (
        effectiveViewMode === "list" ? (
          <div className="grid grid-cols-1 justify-items-center gap-6 md:grid-cols-2 lg:grid-cols-3">
            {filteredEvents.map((event) => (
              <div key={event.id} className="w-full max-w-md">
                <EventCard
                  event={{ ...event, date: event.date }}
                  currentUserId={currentUserId}
                />
              </div>
            ))}
          </div>
        ) : (
          <div className="aspect-[4/3] w-full overflow-hidden rounded-2xl border border-[#F0E4E0] bg-white shadow-sm md:aspect-[2/1] lg:h-[600px]">
            <EventsMap
              events={filteredEvents}
              defaultCity={selectedCity === "ALL" ? userCity || "长沙" : selectedCity}
            />
          </div>
        )
      ) : (
        <div className="surface-card mx-auto max-w-2xl rounded-2xl px-6 py-16 text-center">
          <div className="mb-5 inline-flex h-14 w-14 items-center justify-center rounded-full bg-[#fff0ef]">
            <Calendar className="h-7 w-7 text-[#ff2442]" />
          </div>
          <h2 className="mb-2 text-xl font-semibold text-[#271f1d]">
            {selectedCategory !== "ALL"
              ? isEn
                ? "New sessions for this category are coming soon"
                : "该主题新场次正在筹备上架中"
              : selectedCity === "ALL"
                ? isEn
                  ? "Next week's gatherings are being curated"
                  : "新一期活动正在筹备中"
                : isEn
                  ? `No open events in ${localizeCity(selectedCity, locale)} yet`
                  : `${selectedCity}本周暂未开桌`}
          </h2>
          <p className="mx-auto mb-6 max-w-sm text-sm leading-6 text-[#9d8580]">
            {events.length > 0
              ? isEn
                ? "Switch back to All Formats / All Cities to see currently open events, or sign up to get notified first."
                : "你可以切回「全部场景 / 全部城市」查看当前正在开放报名的活动，或先完成注册以便新局上线第一时间收到提醒。"
              : isEn
                ? `Expanding across ${CITIES.length} cities (Changsha active first). Sign up to receive the next drop.`
                : `我们规划覆盖 ${CITIES.length} 座城市（长沙优先开放），新活动上线后将第一时间通知你。`}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            {(selectedCity !== "ALL" || selectedCategory !== "ALL") &&
              events.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCity("ALL");
                    setSelectedCategory("ALL");
                  }}
                  className="rounded-full bg-[#1f1715] px-5 py-2.5 text-xs font-semibold text-white transition hover:bg-[#332622]"
                >
                  {isEn
                    ? `Show All Open Events (${events.length})`
                    : `查看全部开放活动（${events.length} 场）`}
                </button>
              )}
            {!currentUserId && (
              <Link
                href="/register"
                className="rounded-full bg-[#ff2442] px-5 py-2.5 text-xs font-semibold text-white transition hover:bg-[#e11c38]"
              >
                {isEn ? "Sign Up for Notifications" : "手机号加入 · 接收开桌提醒"}
              </Link>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
