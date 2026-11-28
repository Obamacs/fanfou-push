import { Suspense } from "react";
import { getCachedHeroImageUrl } from "@/lib/cached-queries";
import LoginContent from "./LoginContent";

export const revalidate = 3600;

export default async function LoginPage() {
  const heroSrc = await getCachedHeroImageUrl();
  return (
    <Suspense fallback={<div className="min-h-screen flex items-center justify-center bg-white">加载中...</div>}>
      <LoginContent heroSrc={heroSrc} />
    </Suspense>
  );
}
