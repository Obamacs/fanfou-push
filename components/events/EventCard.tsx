"use client";

import { Card } from "@/components/ui/card";
import { EVENT_TYPE_COLORS } from "@/lib/constants";
import { useLocale } from "@/components/i18n/LocaleProvider";
import {
  formatEventDateLabel,
  localizeCity,
  localizeEventType,
} from "@/lib/i18n/config";
import { getActivityQuickBadges } from "@/lib/activity-types";
import { Calendar, MapPin, Users } from "lucide-react";
import Link from "next/link";
import Image from "next/image";

interface EventCardProps {
  event: {
    id: string;
    title: string;
    titleEn?: string | null;
    type: string;
    city: string;
    date: Date | string;
    imageUrl?: string | null;
    maxAttendees: number;
    priceAmount: number;
    estimatedSpend?: string | null;
    activityMeta?: unknown;
    status: string;
    creator: { id: string; name: string; avatarUrl?: string | null };
    _count: { attendances: number };
  };
  currentUserId?: string;
}

export function EventCard({ event }: EventCardProps) {
  const { locale } = useLocale();
  const isEn = locale === "en";
  const formattedDate = formatEventDateLabel(event.date, locale);

  const confirmed = event._count.attendances;
  const remaining = event.maxAttendees - confirmed;
  const colors = EVENT_TYPE_COLORS[event.type] || EVENT_TYPE_COLORS["其他"];
  const quickBadges = getActivityQuickBadges(
    event.type,
    event.activityMeta,
    locale
  );

  return (
    <Link href={`/events/${event.id}`} className="group block">
      <Card className="surface-card overflow-hidden rounded-lg p-0 transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_26px_70px_rgba(80,35,30,0.14)]">
        <div className="relative aspect-[4/3] overflow-hidden bg-[#fff0ef]">
          {event.imageUrl ? (
            <Image
              src={event.imageUrl}
              alt={isEn ? event.titleEn || event.title : event.title}
              fill
              sizes="(max-width: 768px) 100vw, 33vw"
              className="object-cover transition-transform duration-500 group-hover:scale-105"
            />
          ) : (
            <div className={`flex h-full w-full items-center justify-center ${colors.bg}`}>
              <span className="text-6xl">{colors.icon}</span>
            </div>
          )}
          <div className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/45 to-transparent" />
          <div className="absolute left-4 top-4">
            {event.priceAmount === 0 ? (
              <span className="inline-flex items-center rounded-full bg-white/92 px-3 py-1.5 text-xs font-semibold text-[#271f1d] shadow-sm backdrop-blur-sm">
                {isEn ? "No Deposit · AA" : "免押金 · 餐费 AA"}
              </span>
            ) : (
              <span className="inline-flex items-center rounded-full bg-[#271f1d]/84 px-3 py-1.5 text-xs font-semibold text-white shadow-sm backdrop-blur-sm">
                {isEn
                  ? `¥${event.priceAmount} Deposit · AA`
                  : `押金 ￥${event.priceAmount}（可退）· 餐费 AA`}
              </span>
            )}
          </div>
          <div className="absolute right-4 top-4">
            <span
              className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium shadow-sm ${colors.bg} ${colors.text}`}
            >
              {localizeEventType(event.type, locale)}
            </span>
          </div>
          {event.status === "CANCELLED" && (
            <div className="absolute inset-0 flex items-center justify-center bg-white/60">
              <span className="rounded-full bg-[#f0dfda] px-4 py-1.5 text-sm font-semibold text-[#9d8580]">
                {isEn ? "Cancelled" : "已取消"}
              </span>
            </div>
          )}
        </div>

        <div className="space-y-4 p-5">
          <h3 className="line-clamp-2 text-[18px] font-semibold leading-snug text-[#271f1d] transition-colors group-hover:text-[#ff2442]">
            {isEn ? event.titleEn || event.title : event.title}
          </h3>

          {quickBadges.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {quickBadges.map((b) => (
                <span
                  key={b}
                  className="rounded-full bg-[#fbf7f4] px-2.5 py-0.5 text-[11px] font-medium text-[#6f5a53] ring-1 ring-[#ece0d9]"
                >
                  {b}
                </span>
              ))}
            </div>
          )}

          <div className="space-y-2 text-sm text-[#9d8580]">
            <div className="flex items-center gap-2">
              <Calendar className="h-4 w-4 flex-shrink-0" />
              <span>{formattedDate}</span>
            </div>
            <div className="flex items-center gap-2">
              <MapPin className="h-4 w-4 flex-shrink-0" />
              <span className="truncate">{localizeCity(event.city, locale)}</span>
            </div>
          </div>

          <div className="flex items-center justify-between pt-1">
            <div className="flex items-center gap-1.5">
              <Users className="h-4 w-4 text-[#9d8580]" />
              <span className="text-xs text-[#9d8580]">
                {confirmed}/{event.maxAttendees}
              </span>
              {remaining > 0 && remaining <= 2 && (
                <span className="ml-1 text-xs font-medium text-orange-500">
                  {isEn ? `${remaining} left` : `仅剩 ${remaining} 席`}
                </span>
              )}
            </div>
            <div className="h-1 w-16 overflow-hidden rounded-full bg-[#f0dfda]">
              <div
                className={`h-full rounded-full transition-all duration-500 ${
                  confirmed >= event.maxAttendees
                    ? "bg-orange-400"
                    : confirmed / event.maxAttendees > 0.7
                    ? "bg-amber-400"
                    : "bg-[#ff2442]"
                }`}
                style={{
                  width: `${Math.min(100, (confirmed / event.maxAttendees) * 100)}%`,
                }}
              />
            </div>
          </div>

          <div className="flex items-center gap-2 border-t border-[#f0dfda] pt-3">
            <div className="flex h-6 w-6 items-center justify-center rounded-full bg-[#ff2442]/10 text-xs font-medium text-[#ff2442]">
              {event.creator.name.charAt(0)}
            </div>
            <span className="text-xs text-[#9d8580]">{event.creator.name}</span>
          </div>
        </div>
      </Card>
    </Link>
  );
}
