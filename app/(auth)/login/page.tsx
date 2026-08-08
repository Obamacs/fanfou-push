import { Suspense } from "react";
import { db } from "@/lib/db";
import LoginContent from "./LoginContent";

async function getHeroImageUrl(): Promise<string> {
  try {
    const row = await db.$queryRaw<{ value: string }[]>`
      SELECT value FROM site_settings WHERE key = 'hero_image_url' LIMIT 1
    `;
    return row?.[0]?.value || "/login-hero.jpg";
  } catch {
    return "/login-hero.jpg";
  }
}

export default async function LoginPage() {
  const heroSrc = await getHeroImageUrl();
  return (
    <Suspense fallback={<div className="min-h-screen flex items-center justify-center bg-white">加载中...</div>}>
      <LoginContent heroSrc={heroSrc} />
    </Suspense>
  );
}
