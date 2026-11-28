"use client";

import { useEffect, useRef } from "react";
import { EVENT_TYPE_COLORS } from "@/lib/constants";

interface MapEvent {
  id: string;
  title: string;
  type: string;
  city: string;
  latitude?: number | null;
  longitude?: number | null;
  address?: string | null;
  date: Date | string;
  priceAmount: number;
  maxAttendees: number;
  _count: { attendances: number };
}

interface EventsMapProps {
  events: MapEvent[];
  defaultCity?: string;
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function EventsMap({ events, defaultCity = "上海" }: EventsMapProps) {
  const mapContainer = useRef<HTMLDivElement>(null);
  const map = useRef<AMapMap | null>(null);

  useEffect(() => {
    let isMounted = true;
    let markers: AMapMarker[] = [];
    let infoWindow: AMapInfoWindow | null = null;
    let fitTimer: ReturnType<typeof setTimeout> | null = null;

    const initMap = async () => {
      try {
        const amapKey = process.env.NEXT_PUBLIC_AMAP_KEY;
        if (!amapKey) {
          console.error("NEXT_PUBLIC_AMAP_KEY is not configured");
          return;
        }

        const { default: AMapLoader } = await import("@amap/amap-jsapi-loader");
        const AMap = (await AMapLoader.load({
          key: amapKey,
          version: "2.0",
          plugins: ["AMap.Geocoder"],
        })) as AMapConstructor;

        if (!isMounted || !mapContainer.current) return;

        if (!map.current) {
          map.current = new AMap.Map(mapContainer.current, {
            zoom: 12,
            mapStyle: "amap://styles/light",
          });
        }

        if (!infoWindow) {
          infoWindow = new AMap.InfoWindow({
            offset: new AMap.Pixel(0, -35),
            isCustom: false,
            autoMove: true,
          });
        }

        map.current.clearMap();
        markers = [];

        let hasValidCoordinates = false;
        const cityGeocodeCache = new Map<string, Promise<AMapLocation | null>>();

        const geocodeCityOnce = (cityName: string): Promise<AMapLocation | null> => {
          const cached = cityGeocodeCache.get(cityName);
          if (cached) return cached;

          const promise = new Promise<AMapLocation | null>((resolve) => {
            const geocoder = new AMap.Geocoder({ city: cityName });
            geocoder.getLocation(cityName, (status: string, result: AMapGeocodeResult) => {
              if (status === "complete" && result.geocodes.length > 0) {
                resolve(result.geocodes[0].location);
              } else {
                resolve(null);
              }
            });
          });
          cityGeocodeCache.set(cityName, promise);
          return promise;
        };

        const renderMarker = (event: MapEvent, mLat: number, mLng: number, isMyst: boolean) => {
          if (!isMounted || !map.current) return;
          const colors = EVENT_TYPE_COLORS[event.type] || EVENT_TYPE_COLORS["其他"];

          const markerContent = document.createElement("div");
          markerContent.className = `flex h-10 w-10 items-center justify-center rounded-full shadow-lg border-2 border-white ${
            isMyst ? "bg-[#FFF0F3] text-[#FF2442]" : `${colors.bg} ${colors.text}`
          }`;
          markerContent.textContent = isMyst ? "❓" : colors.icon;
          markerContent.style.cursor = "pointer";
          markerContent.style.transition = "transform 0.2s";
          markerContent.onmouseover = () => {
            markerContent.style.transform = "scale(1.1)";
          };
          markerContent.onmouseout = () => {
            markerContent.style.transform = "scale(1)";
          };

          const marker = new AMap.Marker({
            position: [mLng, mLat],
            content: markerContent,
            extData: event,
          });

          marker.on("click", () => {
            if (!map.current || !infoWindow) return;
            const dateStr = new Intl.DateTimeFormat("zh-CN", {
              month: "short",
              day: "numeric",
              hour: "2-digit",
              minute: "2-digit",
              timeZone: "Asia/Shanghai",
            }).format(new Date(event.date));

            const typeLabel = event.type === "POOL" ? "盲盒聚餐" : escapeHtml(event.type);
            const infoHtml = `
              <div style="padding: 12px; min-width: 220px; font-family: sans-serif;">
                <div style="font-size: 12px; color: #ff2442; font-weight: bold; margin-bottom: 4px;">
                  ${typeLabel}
                </div>
                <div style="font-weight: bold; font-size: 16px; margin-bottom: 8px; color: #2D2420;">
                  ${escapeHtml(event.title)}
                </div>
                <div style="font-size: 13px; color: #666; margin-bottom: 4px;">📅 ${dateStr}</div>
                <div style="font-size: 13px; color: #666; margin-bottom: 12px;">📍 ${
                  isMyst ? "市中心 (地点活动前揭晓)" : escapeHtml(event.address || event.city)
                }</div>
                <a href="/events/${encodeURIComponent(event.id)}" 
                   style="display: block; text-align: center; background: #FF2442; color: white; padding: 8px 0; border-radius: 6px; text-decoration: none; font-weight: 500; font-size: 14px;">
                  查看详情
                </a>
              </div>
            `;
            infoWindow.setContent(infoHtml);
            infoWindow.open(map.current, marker.getPosition());
          });

          markers.push(marker);
          map.current.add(marker);
        };

        for (const event of events) {
          const lng = event.longitude;
          const lat = event.latitude;
          const isMystery = event.type === "POOL" || (!lng && !lat);

          if (isMystery) {
            void geocodeCityOnce(event.city).then((location) => {
              if (!isMounted || !map.current || !location) return;
              const offsetLng = location.lng + (Math.random() - 0.5) * 0.05;
              const offsetLat = location.lat + (Math.random() - 0.5) * 0.05;
              renderMarker(event, offsetLat, offsetLng, true);
              if (!hasValidCoordinates) {
                map.current.setCenter([location.lng, location.lat]);
                hasValidCoordinates = true;
              }
            });
          } else {
            renderMarker(event, lat as number, lng as number, false);
            hasValidCoordinates = true;
          }
        }

        if (events.length > 0) {
          fitTimer = setTimeout(() => {
            if (!isMounted || !map.current) return;
            if (markers.length > 1) {
              map.current.setFitView(markers, false, [50, 50, 50, 50]);
            } else if (markers.length === 1) {
              map.current.setCenter(markers[0].getPosition());
              map.current.setZoom(14);
            }
          }, 500);
        } else {
          void geocodeCityOnce(defaultCity).then((location) => {
            if (!isMounted || !map.current || !location) return;
            map.current.setCenter([location.lng, location.lat]);
          });
        }
      } catch (err) {
        console.error("Failed to load AMap", err);
      }
    };

    void initMap();

    return () => {
      isMounted = false;
      if (fitTimer) clearTimeout(fitTimer);
      if (map.current) {
        map.current.destroy();
        map.current = null;
      }
    };
  }, [events, defaultCity]);

  return (
    <div
      ref={mapContainer}
      className="w-full h-full min-h-[500px] rounded-2xl overflow-hidden border border-[#F0E4E0] shadow-sm bg-[#FFFAF8]/20"
    />
  );
}
