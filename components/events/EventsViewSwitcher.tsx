"use client";

import { useMemo, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { EventCard } from "@/components/events/EventCard";
import { CITIES } from "@/lib/constants";
import { Calendar, Map as MapIcon, List, MapPin } from "lucide-react";

const EventsMap = dynamic(
  () => import("@/components/events/EventsMap").then((mod) => mod.EventsMap),
  { ssr: false }
);

interface EventItem {
  id: string;
  title: string;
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
  status: string;
  creator: { id: string; name: string; avatarUrl?: string | null };
  _count: { attendances: number };
}

interface EventsViewSwitcherProps {
  events: EventItem[];
  userCity: string;
  currentUserId?: string;
}

export function EventsViewSwitcher({
  events,
  userCity,
  currentUserId,
}: EventsViewSwitcherProps) {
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
  const [viewMode, setViewMode] = useState<"list" | "map">("list");

  const filteredEvents = useMemo(() => {
    if (selectedCity === "ALL") return events;
    return events.filter((ev) => ev.city.includes(selectedCity));
  }, [events, selectedCity]);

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
    <div className="w-full">
      {/* City Filter Bar + Conditional Map Toggle */}
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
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
            全部城市 ({events.length})
          </button>

          {citiesWithEvents.map(({ city, count }) => (
            <button
              key={city}
              type="button"
              onClick={() => setSelectedCity(city)}
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition ${
                selectedCity === city
                  ? "bg-[#ff2442] text-white shadow-xs"
                  : "border border-[#e7d8d0] bg-white text-[#5d4741] hover:border-[#ff2442]/40 hover:text-[#ff2442]"
              }`}
            >
              <MapPin className="h-3 w-3" />
              {city} ({count})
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
              列表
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
              地图
            </button>
          </div>
        )}
      </div>

      {/* Gentle notice if user's own city has no upcoming tables yet */}
      {userCity && !userCityHasEvents && events.length > 0 && selectedCity === "ALL" && (
        <div className="mb-6 rounded-2xl border border-[#f0dfd7] bg-white px-4 py-3 text-xs leading-6 text-[#755f58]">
          你当前设置的城市「<strong className="text-[#271f1d]">{userCity}</strong>」本周暂未开桌，以下为你展示全国其他城市正在开放报名的餐桌。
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
            {selectedCity === "ALL"
              ? "新一期周四晚餐正在筹备中"
              : `${selectedCity}本周暂未开桌`}
          </h2>
          <p className="mx-auto mb-6 max-w-sm text-sm leading-6 text-[#9d8580]">
            {events.length > 0
              ? "你可以切换查看其他正在开放报名的城市餐桌，或先完成注册以便新桌上线时收到通知。"
              : `我们规划覆盖 ${CITIES.length} 座城市（长沙优先开放），新活动上线后将第一时间通知你。`}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            {selectedCity !== "ALL" && events.length > 0 && (
              <button
                type="button"
                onClick={() => setSelectedCity("ALL")}
                className="rounded-full bg-[#1f1715] px-5 py-2.5 text-xs font-semibold text-white transition hover:bg-[#332622]"
              >
                查看全部城市活动（{events.length} 场）
              </button>
            )}
            {!currentUserId && (
              <Link
                href="/register"
                className="rounded-full bg-[#ff2442] px-5 py-2.5 text-xs font-semibold text-white transition hover:bg-[#e11c38]"
              >
                手机号加入 · 接收开桌提醒
              </Link>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
