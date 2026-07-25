import { NextRequest, NextResponse } from "next/server";

const SUPABASE_URL = "https://lwercdnrvxrsnjjvojfx.supabase.co";

// This route exists ONLY to serve public storage objects (images) we
// uploaded ourselves, proxied through our own domain so they load
// reliably in regions where Supabase's own domain is unreliable. It must
// never become a general-purpose authenticated proxy to the Supabase
// project — that would let any caller reach anything the anon key/RLS
// permits, using our server as a relay.
const PUBLIC_OBJECT_PREFIX = "/storage/v1/object/public/";

// Headers that are safe to forward to Supabase. Cloudflare/Vercel-specific
// headers (cf-*, x-forwarded-*, etc.) can cause Supabase to require
// authentication even for public storage objects.
const SAFE_HEADERS = new Set([
  "accept",
  "accept-encoding",
  "accept-language",
  "cache-control",
  "if-none-match",
  "if-modified-since",
  "range",
]);

async function proxy(req: NextRequest) {
  const url = new URL(req.url);
  const path = url.pathname.replace(/^\/api\/supabase/, "");

  if (!path.startsWith(PUBLIC_OBJECT_PREFIX)) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const apikey =
    process.env.SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    null;
  if (!apikey) {
    console.error("Supabase proxy: no anon key configured");
    return NextResponse.json(
      { error: "代理服务未配置" },
      { status: 500 }
    );
  }

  // Inject apikey as URL parameter — Vercel's runtime may strip custom
  // headers from outbound fetch calls.
  const target = `${SUPABASE_URL}${path}?apikey=${encodeURIComponent(apikey)}`;

  const headers = new Headers();

  // Only forward safe headers — Vercel/Cloudflare headers trigger auth
  req.headers.forEach((value, key) => {
    if (SAFE_HEADERS.has(key.toLowerCase())) {
      headers.set(key, value);
    }
  });
  headers.set("apikey", apikey);
  headers.set("authorization", `Bearer ${apikey}`);

  try {
    const resp = await fetch(target, {
      method: "GET",
      headers,
    });

    const respHeaders = new Headers(resp.headers);
    respHeaders.set("Cache-Control", "public, max-age=31536000, immutable");
    // Strip Supabase's Cloudflare cookies to avoid leaking to our domain
    respHeaders.delete("set-cookie");

    return new NextResponse(resp.body, {
      status: resp.status,
      statusText: resp.statusText,
      headers: respHeaders,
    });
  } catch (err) {
    console.error("Supabase proxy error:", err);
    return NextResponse.json(
      { error: "代理请求失败" },
      { status: 502 }
    );
  }
}

export async function GET(req: NextRequest) {
  return proxy(req);
}

export async function HEAD(req: NextRequest) {
  return proxy(req);
}
