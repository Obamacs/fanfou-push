"use client";

import { useState } from "react";
import {
  Check,
  Copy,
  ExternalLink,
  MapPin,
  Minus,
  Navigation,
  Plus,
} from "lucide-react";
import { useLocale } from "@/components/i18n/LocaleProvider";

interface AMapProps {
  eventId?: string;
  latitude?: number | null;
  longitude?: number | null;
  address?: string | null;
  city?: string;
  title?: string;
  resolvedName?: string | null;
  resolvedAddress?: string | null;
  district?: string | null;
}

export function AMap({
  eventId,
  latitude,
  longitude,
  address,
  city,
  title,
  resolvedName,
  resolvedAddress,
  district,
}: AMapProps) {
  const { locale } = useLocale();
  const isEn = locale === "en";
  const [zoom, setZoom] = useState(16);
  const [imgError, setImgError] = useState(false);
  const [copied, setCopied] = useState(false);

  const hasCoords =
    typeof latitude === "number" &&
    typeof longitude === "number" &&
    Number.isFinite(latitude) &&
    Number.isFinite(longitude);

  const displayName = resolvedName || title || address || "活动地点";
  const displayAddress = resolvedAddress || address || city || "具体地址见活动说明";

  const mapImageUrl =
    eventId && hasCoords
      ? `/api/amap/static-map?eventId=${encodeURIComponent(eventId)}&zoom=${zoom}`
      : null;

  const amapNavUrl = hasCoords
    ? `https://uri.amap.com/marker?position=${longitude.toFixed(6)},${latitude.toFixed(6)}&name=${encodeURIComponent(displayName)}&src=meal-meet&coordinate=gaode&callnative=1`
    : `https://uri.amap.com/search?keyword=${encodeURIComponent(address || title || city || "")}&city=${encodeURIComponent(city || "")}&src=meal-meet&callnative=1`;

  const handleCopyAddress = async () => {
    try {
      await navigator.clipboard.writeText(displayAddress);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard API unavailable
    }
  };

  return (
    <div className="overflow-hidden rounded-2xl bg-white">
      {/* Official AMap High-DPI Map Canvas */}
      <div className="relative h-[260px] w-full bg-[#f6eee9] sm:h-[320px]">
        {mapImageUrl && !imgError ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={mapImageUrl}
            alt={`${displayName} 高德地图位置`}
            className="h-full w-full object-cover transition-opacity duration-300"
            onError={() => setImgError(true)}
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-gradient-to-br from-[#fff5f2] to-[#f4e7e0] px-6 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#ff2442]/10 text-[#ff2442]">
              <MapPin className="h-6 w-6" />
            </div>
            <p className="text-sm font-semibold text-[#2d2420]">{displayName}</p>
            <p className="max-w-sm text-xs text-[#8b736c]">{displayAddress}</p>
          </div>
        )}

        {/* Top-left AMap Verified Pill */}
        <div className="pointer-events-none absolute left-3.5 top-3.5 inline-flex items-center gap-1.5 rounded-full border border-black/10 bg-[#18110f]/82 px-3 py-1 text-[11px] font-medium text-white shadow-sm backdrop-blur-md">
          <span className="h-1.5 w-1.5 rounded-full bg-[#ff2442]" />
          {isEn ? "AMap Verified Pin" : "高德地图精准定位"}
          {district ? ` · ${district}` : city ? ` · ${city}` : ""}
        </div>

        {/* Top-right Zoom Controls */}
        {mapImageUrl && !imgError && (
          <div className="absolute right-3.5 top-3.5 flex flex-col overflow-hidden rounded-xl border border-[#e7d8d0] bg-white/95 shadow-md backdrop-blur-md">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(18, z + 1))}
              disabled={zoom >= 18}
              aria-label="放大地图"
              className="flex h-8 w-8 items-center justify-center text-[#2d2420] transition hover:bg-[#fff2ef] disabled:opacity-35"
            >
              <Plus className="h-4 w-4" />
            </button>
            <div className="h-px bg-[#ece0d9]" />
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(13, z - 1))}
              disabled={zoom <= 13}
              aria-label="缩小地图"
              className="flex h-8 w-8 items-center justify-center text-[#2d2420] transition hover:bg-[#fff2ef] disabled:opacity-35"
            >
              <Minus className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>

      {/* Bottom Resolved Address & Navigation Actions */}
      <div className="flex flex-col gap-4 border-t border-[#f0e4dd] bg-white p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 text-sm font-bold text-[#1f1715]">
              <MapPin className="h-4 w-4 shrink-0 text-[#ff2442]" />
              {displayName}
            </span>
            {city && (
              <span className="rounded-full bg-[#fff3f1] px-2 py-0.5 text-[11px] font-medium text-[#ff2442]">
                {city}
                {district ? ` · ${district}` : ""}
              </span>
            )}
          </div>
          <p className="text-xs leading-5 text-[#6f5a53]">{displayAddress}</p>
          {address && resolvedAddress && address !== resolvedAddress && (
            <p className="text-[11px] text-[#9b847c]">活动备注：{address}</p>
          )}
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleCopyAddress()}
            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[#e7d8d0] bg-[#fbf7f4] px-3.5 text-xs font-medium text-[#4b3a35] transition hover:border-[#ff2442]/40 hover:text-[#ff2442] active:scale-95"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-600" />
                {isEn ? "Copied" : "已复制地址"}
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                {isEn ? "Copy Address" : "复制地址"}
              </>
            )}
          </button>

          <a
            href={amapNavUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#ff2442] px-4 text-xs font-semibold text-white shadow-sm transition hover:bg-[#e11c38] active:scale-95"
          >
            <Navigation className="h-3.5 w-3.5" />
            {isEn ? "Navigate in AMap" : "高德地图导航"}
            <ExternalLink className="h-3 w-3 opacity-80" />
          </a>
        </div>
      </div>
    </div>
  );
}
