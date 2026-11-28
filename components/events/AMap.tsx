"use client";

import { useEffect, useRef } from "react";

interface AMapProps {
  latitude?: number | null;
  longitude?: number | null;
  address?: string | null;
  city?: string;
  title?: string;
}

export function AMap({
  latitude,
  longitude,
  address,
  city,
  title,
}: AMapProps) {
  const mapContainer = useRef<HTMLDivElement>(null);
  const map = useRef<AMapMap | null>(null);

  useEffect(() => {
    let isMounted = true;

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
            zoom: 13,
            center: [116.397428, 39.90923],
            mapStyle: "amap://styles/light",
          });
        } else {
          map.current.clearMap();
        }

        const addMarker = (lng: number, lat: number) => {
          if (!isMounted || !map.current) return;
          const marker = new AMap.Marker({
            position: [lng, lat],
            title: title || address || "活动地点",
            map: map.current,
          });

          const escapeHtml = (str: string) =>
            str
              .replace(/&/g, "&amp;")
              .replace(/</g, "&lt;")
              .replace(/>/g, "&gt;")
              .replace(/"/g, "&quot;")
              .replace(/'/g, "&#039;");

          const infoWindow = new AMap.InfoWindow({
            content: `<div style="padding: 8px;">
              <div style="font-weight: bold;">${escapeHtml(title || "活动地点")}</div>
              ${address ? `<div style="font-size: 12px; color: #666;">${escapeHtml(address)}</div>` : ""}
            </div>`,
            offset: new AMap.Pixel(0, -30),
          });

          marker.on("click", () => {
            if (map.current) {
              infoWindow.open(map.current, marker.getPosition());
            }
          });
        };

        const geocodeCity = (cityName: string) => {
          const geocoder = new AMap.Geocoder({ city: cityName });
          geocoder.getLocation(cityName, (status: string, result: AMapGeocodeResult) => {
            if (!isMounted || !map.current) return;
            if (status === "complete" && result.geocodes.length > 0) {
              const { location } = result.geocodes[0];
              map.current.setCenter([location.lng, location.lat]);
              addMarker(location.lng, location.lat);
            }
          });
        };

        if (latitude && longitude) {
          map.current.setCenter([longitude, latitude]);
          addMarker(longitude, latitude);
        } else if (city) {
          geocodeCity(city);
        }
      } catch (err) {
        console.error("Failed to load AMap", err);
      }
    };

    void initMap();

    return () => {
      isMounted = false;
      if (map.current) {
        map.current.destroy();
        map.current = null;
      }
    };
  }, [address, city, latitude, longitude, title]);

  return (
    <div
      ref={mapContainer}
      style={{
        width: "100%",
        height: "400px",
        borderRadius: "8px",
        overflow: "hidden",
      }}
    />
  );
}
