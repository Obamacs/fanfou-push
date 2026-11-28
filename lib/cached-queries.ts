import { unstable_cache } from "next/cache";
import { db } from "@/lib/db";

export interface RuntimeSettings {
  serviceFeeRate: number;
  wechatQRCodeUrl: string;
  alipayQRCodeUrl: string;
  minUsersForMatch: number;
  maxMatchGroupSize: number;
  matchExpirationHours: number;
  eventCreationBanDuration: number;
}

const DEFAULT_RUNTIME_SETTINGS: RuntimeSettings = {
  serviceFeeRate: 20,
  wechatQRCodeUrl: "",
  alipayQRCodeUrl: "",
  minUsersForMatch: 6,
  maxMatchGroupSize: 6,
  matchExpirationHours: 48,
  eventCreationBanDuration: 7,
};

export const getCachedHeroImageUrl = unstable_cache(
  async (): Promise<string> => {
    try {
      const setting = await db.siteSetting.findUnique({
        where: { key: "hero_image_url" },
        select: { value: true },
      });
      return setting?.value || "/login-hero.jpg";
    } catch {
      return "/login-hero.jpg";
    }
  },
  ["hero-image-url"],
  { tags: ["hero-image"], revalidate: 3600 }
);

export const getCachedRuntimeSettings = unstable_cache(
  async (): Promise<RuntimeSettings> => {
    try {
      const row = await db.appSettings.findUnique({
        where: { key: "runtime_settings" },
        select: { value: true },
      });
      if (!row) return DEFAULT_RUNTIME_SETTINGS;
      const parsed = JSON.parse(row.value) as Partial<RuntimeSettings>;
      return {
        ...DEFAULT_RUNTIME_SETTINGS,
        ...parsed,
        serviceFeeRate:
          typeof parsed.serviceFeeRate === "number"
            ? parsed.serviceFeeRate
            : DEFAULT_RUNTIME_SETTINGS.serviceFeeRate,
      };
    } catch {
      return DEFAULT_RUNTIME_SETTINGS;
    }
  },
  ["runtime-settings"],
  { tags: ["runtime-settings"], revalidate: 300 }
);

export const getCachedOnboardingMeta = unstable_cache(
  async () => {
    const [interests, questions] = await Promise.all([
      db.interest.findMany({ orderBy: { name: "asc" } }),
      db.questionnaireQuestion.findMany({ orderBy: { order: "asc" } }),
    ]);
    return { interests, questions };
  },
  ["onboarding-meta"],
  { tags: ["onboarding-meta"], revalidate: 3600 }
);
