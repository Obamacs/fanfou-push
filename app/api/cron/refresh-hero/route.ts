import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSupabaseServiceClient } from "@/lib/supabase";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// 7个高级场景轮换 — 每周自动切换主题
const HERO_PROMPTS = [
  "cinematic overhead shot of elegant Chinese round dinner table set for 6, dark lacquered wood, bone china plates red floral pattern, gold chopsticks, Peking duck centerpiece, dim candlelight, autumn maple leaves scattered, moody editorial food photography, deep shadows warm amber, luxury magazine style, no people, no text",
  "intimate upscale Shanghai private dining room night, 6 place settings marble table, white chrysanthemum celadon vase, bamboo steamer baskets soup dumplings, misty atmosphere, chiaroscuro lighting, red lanterns, luxury editorial style, no text, cinematic",
  "aerial view elegant Chinese hotpot dinner for 6, brass pot simmering broth center, elegant stone table, colorful raw ingredients arranged artfully, steam curling upward, premium food editorial photography, moody sophisticated, warm restaurant lighting, no people, no text",
  "twilight rooftop terrace dinner scene modern Chinese city, 6-seat round table linen cloth, bokeh city lights background, modern Chinese cuisine plating, osmanthus flowers candles, dusk golden-hour light, high-fashion editorial food photography, no text",
  "moody dark still-life single elegant place setting Chinese restaurant, crimson chopsticks, gold-rimmed porcelain bowl soup, folded paper fortune, willow-pattern plate, single tea light, dark slate background, luxury product photography, deep focus, no text",
  "wide shot traditional Chinese courtyard restaurant night, stone lanterns glowing amber, 6-seat banquet table under wisteria arbor, lacquered dishes steam rising, reflections wet stone floor, cinematic atmospheric, rich colors, no text, no people",
  "close-up cinematic shot elegant Chinese feast, steaming braised whole fish, mapo tofu clay pot, century egg platter, dark restaurant ambience, neon red lantern highlights, journalistic yet luxurious food aesthetic, film grain, no text, no faces",
];

function assertCronAuthorized(req: NextRequest): NextResponse | null {
  if (!process.env.CRON_SECRET) {
    return NextResponse.json({ error: "Not configured" }, { status: 500 });
  }
  const authHeader = req.headers.get("authorization");
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  return null;
}

function getWeeklyPrompt(): { prompt: string; weekNumber: number } {
  const now = new Date();
  const startOfYear = new Date(now.getFullYear(), 0, 1);
  const weekNumber = Math.floor(
    (now.getTime() - startOfYear.getTime()) / (7 * 24 * 60 * 60 * 1000)
  );
  return {
    prompt: HERO_PROMPTS[weekNumber % HERO_PROMPTS.length],
    weekNumber,
  };
}

async function ensureBucketExists() {
  const supabase = getSupabaseServiceClient();
  const { data: buckets } = await supabase.storage.listBuckets();
  const exists = buckets?.some((b) => b.name === "site-assets");
  if (!exists) {
    await supabase.storage.createBucket("site-assets", {
      public: true,
      fileSizeLimit: 5 * 1024 * 1024, // 5MB
    });
  }
}

export async function GET(req: NextRequest) {
  const unauthorized = assertCronAuthorized(req);
  if (unauthorized) return unauthorized;

  const { prompt, weekNumber } = getWeeklyPrompt();
  const weekTag = new Date().toISOString().slice(0, 10);

  try {
    console.log(`[HeroRefresh] Week ${weekNumber} — generating image...`);

    // 生成图片 — Pollinations.ai (完全免费，无需 API key)
    const encodedPrompt = encodeURIComponent(
      prompt + ", ultra high quality, 8k, professional photography, award winning"
    );
    const negPrompt = encodeURIComponent(
      "text, watermark, logo, cartoon, anime, blurry, low quality, ugly, deformed"
    );
    const imageUrl = `https://image.pollinations.ai/prompt/${encodedPrompt}?width=832&height=1216&seed=${weekNumber}&nologo=true&negative=${negPrompt}&model=flux`;

    const imgRes = await fetch(imageUrl, {
      signal: AbortSignal.timeout(55000),
    });
    if (!imgRes.ok) throw new Error(`Image generation failed: ${imgRes.status}`);
    const imgBuffer = await imgRes.arrayBuffer();

    // 确保 Supabase bucket 存在
    await ensureBucketExists();

    // 上传到 Supabase Storage
    const supabase = getSupabaseServiceClient();
    const filePath = `hero/login-hero-${weekTag}.jpg`;
    const { error: uploadError } = await supabase.storage
      .from("site-assets")
      .upload(filePath, imgBuffer, {
        contentType: "image/jpeg",
        upsert: true,
      });

    if (uploadError) throw new Error(`Upload failed: ${uploadError.message}`);

    // 获取公开 URL
    const { data: urlData } = supabase.storage
      .from("site-assets")
      .getPublicUrl(filePath);
    const publicUrl = urlData.publicUrl;

    // 通过 Cloudflare 代理访问（防 GFW）
    const appUrl = process.env.NEXTAUTH_URL || "https://meal-meet.com";
    const proxiedUrl = publicUrl.replace(
      "https://lwercdnrvxrsnjjvojfx.supabase.co",
      `${appUrl}/api/supabase`
    );

    // 存入 DB，登录页自动读取新 URL
    await db.siteSetting.upsert({
      where: { key: "hero_image_url" },
      create: { key: "hero_image_url", value: proxiedUrl },
      update: { value: proxiedUrl },
    });

    console.log(`[HeroRefresh] ✅ New hero image: ${proxiedUrl}`);

    return NextResponse.json({
      success: true,
      url: proxiedUrl,
      week: weekTag,
      weekNumber,
    });
  } catch (error) {
    console.error("[HeroRefresh] Error:", error);
    return NextResponse.json(
      { error: "Failed to refresh hero image", detail: String(error) },
      { status: 500 }
    );
  }
}
