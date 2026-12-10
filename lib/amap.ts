import { unstable_cache } from "next/cache";

export interface AmapResolvedLocation {
  name: string;
  formattedAddress: string;
  province: string;
  city: string;
  district: string;
  latitude: number;
  longitude: number;
  adcode?: string;
  poiId?: string;
  source: "poi" | "geocode";
}

function getAmapWebKey(): string | null {
  const key = process.env.AMAP_WEB_KEY?.trim();
  return key && key.length > 0 ? key : null;
}

function parseLonLat(locationStr: unknown): { longitude: number; latitude: number } | null {
  if (typeof locationStr !== "string") return null;
  const [lngStr, latStr] = locationStr.split(",");
  const longitude = Number(lngStr);
  const latitude = Number(latStr);
  if (!Number.isFinite(longitude) || !Number.isFinite(latitude)) return null;
  if (Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return null;
  return { longitude, latitude };
}

function toCleanString(val: unknown): string {
  if (typeof val === "string") return val.trim();
  return "";
}

function composeFullAddress(
  province: string,
  city: string,
  district: string,
  detail: string
): string {
  const parts: string[] = [];
  if (province && !detail.startsWith(province)) parts.push(province);
  if (city && city !== province && !detail.includes(city)) parts.push(city);
  if (district && !detail.includes(district)) parts.push(district);
  if (detail) parts.push(detail);
  return parts.join("");
}

function buildSearchCandidates(rawAddress: string, city?: string): string[] {
  const normalized = rawAddress
    .replace(/[：:]/g, " ")
    .replace(/[（）()【】\[\]]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  const candidates = new Set<string>();
  if (normalized) candidates.add(normalized);

  // If rawAddress has a colon (e.g. "长沙市天心区碧湘楚巷：天符台"), also try the specific venue part
  const colonParts = rawAddress
    .split(/[：:]/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (colonParts.length >= 2) {
    const tail = colonParts[colonParts.length - 1];
    const prev = colonParts[colonParts.length - 2]
      .replace(/^(中国)?[\u4e00-\u9fa5]{2,5}省/, "")
      .replace(/^[\u4e00-\u9fa5]{2,5}市/, "")
      .replace(/^[\u4e00-\u9fa5]{2,5}[区县]/, "")
      .trim();
    if (prev && tail) candidates.add(`${prev} ${tail}`);
    if (tail.length >= 2) candidates.add(tail);
  }

  // Strip city prefix if redundant for POI search
  if (city && normalized.startsWith(city)) {
    const stripped = normalized.replace(new RegExp(`^${city}市?`), "").trim();
    if (stripped.length >= 2) candidates.add(stripped);
  }

  return Array.from(candidates);
}

async function searchPoiOnce(
  keywords: string,
  city: string | undefined,
  key: string
): Promise<AmapResolvedLocation | null> {
  const params = new URLSearchParams({
    keywords,
    offset: "3",
    page: "1",
    extensions: "base",
    key,
  });
  if (city) {
    params.set("city", city);
    params.set("citylimit", "true");
  }

  const res = await fetch(
    `https://restapi.amap.com/v3/place/text?${params.toString()}`,
    {
      signal: AbortSignal.timeout(8000),
      cache: "no-store",
    }
  );
  if (!res.ok) return null;

  const data = (await res.json()) as {
    status?: string;
    pois?: Array<Record<string, unknown>>;
  };
  if (data.status !== "1" || !Array.isArray(data.pois) || data.pois.length === 0) {
    return null;
  }

  const poi = data.pois[0];
  const coords = parseLonLat(poi.location);
  if (!coords) return null;

  const pname = toCleanString(poi.pname);
  const cityname = toCleanString(poi.cityname);
  const adname = toCleanString(poi.adname);
  const poiAddress = toCleanString(poi.address);
  const poiName = toCleanString(poi.name) || keywords;

  return {
    name: poiName,
    formattedAddress:
      composeFullAddress(pname, cityname, adname, poiAddress || poiName) ||
      poiName,
    province: pname,
    city: cityname || city || "",
    district: adname,
    latitude: coords.latitude,
    longitude: coords.longitude,
    adcode: toCleanString(poi.adcode) || undefined,
    poiId: toCleanString(poi.id) || undefined,
    source: "poi",
  };
}

async function geocodeOnce(
  address: string,
  city: string | undefined,
  key: string
): Promise<AmapResolvedLocation | null> {
  const params = new URLSearchParams({
    address,
    key,
  });
  if (city) {
    params.set("city", city);
  }

  const res = await fetch(
    `https://restapi.amap.com/v3/geocode/geo?${params.toString()}`,
    {
      signal: AbortSignal.timeout(8000),
      cache: "no-store",
    }
  );
  if (!res.ok) return null;

  const data = (await res.json()) as {
    status?: string;
    geocodes?: Array<Record<string, unknown>>;
  };
  if (
    data.status !== "1" ||
    !Array.isArray(data.geocodes) ||
    data.geocodes.length === 0
  ) {
    return null;
  }

  const geo = data.geocodes[0];
  const coords = parseLonLat(geo.location);
  if (!coords) return null;

  const formatted = toCleanString(geo.formatted_address) || address;
  const province = toCleanString(geo.province);
  const cityname = toCleanString(geo.city) || city || "";
  const district = toCleanString(geo.district);

  return {
    name: address,
    formattedAddress: formatted,
    province,
    city: cityname,
    district,
    latitude: coords.latitude,
    longitude: coords.longitude,
    adcode: toCleanString(geo.adcode) || undefined,
    source: "geocode",
  };
}

/**
 * Resolve a venue name or street address via AMap Web Service API
 * (POI text search first for accurate venue/restaurant pinning, falling back to Geocoder).
 */
export async function resolveAmapLocation(
  placeName: string,
  city?: string | null
): Promise<AmapResolvedLocation | null> {
  const key = getAmapWebKey();
  const trimmed = placeName.trim();
  if (!key || !trimmed) return null;

  const cleanCity = city?.trim() || undefined;
  const candidates = buildSearchCandidates(trimmed, cleanCity);

  try {
    for (const candidate of candidates) {
      const poi = await searchPoiOnce(candidate, cleanCity, key);
      if (poi) return poi;
    }

    // Fallback to AMap geocoder
    const compactAddress = trimmed.replace(/[：:]/g, "");
    const geocoded = await geocodeOnce(compactAddress, cleanCity, key);
    if (geocoded) return geocoded;
  } catch (err) {
    console.error("[AMap] Failed to resolve location:", err);
  }

  return null;
}

export const getCachedAmapLocation = unstable_cache(
  async (
    placeName: string,
    city?: string
  ): Promise<AmapResolvedLocation | null> => {
    return resolveAmapLocation(placeName, city);
  },
  ["amap-location-v1"],
  { revalidate: 86400 }
);

export function buildAmapStaticMapUrl(params: {
  longitude: number;
  latitude: number;
  zoom?: number;
  width?: number;
  height?: number;
}): string | null {
  const key = getAmapWebKey();
  if (!key) return null;

  const zoom = Math.min(18, Math.max(10, Math.round(params.zoom ?? 16)));
  const width = Math.min(1024, Math.max(300, Math.round(params.width ?? 750)));
  const height = Math.min(1024, Math.max(200, Math.round(params.height ?? 420)));
  const loc = `${params.longitude.toFixed(6)},${params.latitude.toFixed(6)}`;

  const query = new URLSearchParams({
    location: loc,
    zoom: String(zoom),
    size: `${width}*${height}`,
    scale: "2",
    markers: `large,0xFF2442,A:${loc}`,
    key,
  });

  return `https://restapi.amap.com/v3/staticmap?${query.toString()}`;
}

export function buildAmapNavigationUrl(params: {
  longitude: number;
  latitude: number;
  name: string;
}): string {
  const loc = `${params.longitude.toFixed(6)},${params.latitude.toFixed(6)}`;
  const query = new URLSearchParams({
    position: loc,
    name: params.name,
    src: "meal-meet",
    coordinate: "gaode",
    callnative: "1",
  });
  return `https://uri.amap.com/marker?${query.toString()}`;
}
