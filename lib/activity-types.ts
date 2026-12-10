import { z } from "zod";
import type { Locale } from "@/lib/i18n/config";

export type ActivityVertical =
  | "DINING"
  | "ENGLISH_CORNER"
  | "CAMPING"
  | "RUNNING"
  | "SOCIAL";

export const activityMetaSchema = z
  .object({
    // Common vertical controls
    revealAddressHoursBefore: z.number().int().min(0).max(168).optional(),
    waiverRequired: z.boolean().optional(),
    meetingPoint: z.string().max(150).optional(),

    // English Corner (英语角)
    englishLevel: z
      .enum(["ALL_LEVELS", "BEGINNER", "INTERMEDIATE", "FLUENT"])
      .optional(),
    topic: z.string().max(120).optional(),
    hostLanguage: z.enum(["ENGLISH_ONLY", "BILINGUAL"]).optional(),
    hasNativeSpeaker: z.boolean().optional(),
    icebreakerFormat: z.string().max(100).optional(),

    // Outdoor Camping (户外露营)
    campStyle: z.enum(["GLAMPING", "CAR_CAMPING", "HIKING_CAMP"]).optional(),
    duration: z.enum(["HALF_DAY", "FULL_DAY", "OVERNIGHT"]).optional(),
    gearProvided: z.boolean().optional(),
    gearChecklist: z.string().max(300).optional(),
    weatherPolicy: z.string().max(200).optional(),

    // City Running (城市跑步)
    distanceKm: z.number().min(1).max(100).optional(),
    paceGroup: z.string().max(80).optional(),
    routeType: z.string().max(120).optional(),
    bagDrop: z.boolean().optional(),
    afterSocial: z.string().max(120).optional(),

    // Shared outdoor difficulty
    difficulty: z.enum(["EASY", "MODERATE", "CHALLENGING"]).optional(),
  })
  .strict();

export type ActivityMeta = z.infer<typeof activityMetaSchema>;

export function getActivityVertical(type: string): ActivityVertical {
  if (type === "英语角") return "ENGLISH_CORNER";
  if (type === "户外露营" || type === "户外探索") return "CAMPING";
  if (type === "城市跑步" || type === "运动健身") return "RUNNING";
  if (type === "聚餐晚宴" || type === "饮品小聚" || type === "POOL") {
    return "DINING";
  }
  return "SOCIAL";
}

export function parseActivityMeta(raw: unknown): ActivityMeta | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const parsed = activityMetaSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}

/**
 * Default address reveal hours before event start:
 * - Blind Dinner / Drinks: 24h before (preserves mystery & privacy)
 * - English Corner / Camping / Running: 0h (can reveal immediately upon login/confirmation or per custom override)
 */
export function getAddressRevealHours(
  type: string,
  meta: ActivityMeta | null
): number {
  if (typeof meta?.revealAddressHoursBefore === "number") {
    return meta.revealAddressHoursBefore;
  }
  const vertical = getActivityVertical(type);
  return vertical === "DINING" ? 24 : 12;
}

export function getDefaultMaxAttendees(type: string): number {
  const vertical = getActivityVertical(type);
  switch (vertical) {
    case "ENGLISH_CORNER":
      return 8;
    case "CAMPING":
      return 12;
    case "RUNNING":
      return 15;
    default:
      return 6;
  }
}

const ENGLISH_LEVEL_LABELS: Record<
  NonNullable<ActivityMeta["englishLevel"]>,
  { zh: string; en: string }
> = {
  ALL_LEVELS: { zh: "不限水平 · 开口就好", en: "All Levels Welcome" },
  BEGINNER: { zh: "零基础 / 初级友好", en: "Beginner Friendly" },
  INTERMEDIATE: { zh: "日常口语交流", en: "Intermediate" },
  FLUENT: { zh: "进阶深度讨论", en: "Fluent / Advanced" },
};

const HOST_LANG_LABELS: Record<
  NonNullable<ActivityMeta["hostLanguage"]>,
  { zh: string; en: string }
> = {
  ENGLISH_ONLY: { zh: "全英文沉浸", en: "English Only" },
  BILINGUAL: { zh: "中英双语辅助", en: "Bilingual Friendly" },
};

const CAMP_STYLE_LABELS: Record<
  NonNullable<ActivityMeta["campStyle"]>,
  { zh: string; en: string }
> = {
  GLAMPING: { zh: "轻奢拎包露营", en: "Glamping (No Gear Needed)" },
  CAR_CAMPING: { zh: "自驾装备露营", en: "Car Camping" },
  HIKING_CAMP: { zh: "轻徒步野营", en: "Hiking & Camp" },
};

const DURATION_LABELS: Record<
  NonNullable<ActivityMeta["duration"]>,
  { zh: string; en: string }
> = {
  HALF_DAY: { zh: "半日轻体验", en: "Half-Day" },
  FULL_DAY: { zh: "全日户外", en: "Full-Day" },
  OVERNIGHT: { zh: "两天一夜过夜", en: "Overnight (2D1N)" },
};

const DIFFICULTY_LABELS: Record<
  NonNullable<ActivityMeta["difficulty"]>,
  { zh: string; en: string }
> = {
  EASY: { zh: "新手友好 · 轻松", en: "Beginner Friendly" },
  MODERATE: { zh: "中等强度", en: "Moderate" },
  CHALLENGING: { zh: "进阶挑战", en: "Challenging" },
};

export interface ActivityDetailItem {
  icon: string;
  label: string;
  value: string;
}

export function getActivityDetailSection(
  type: string,
  rawMeta: unknown,
  locale: Locale
): {
  heading: string;
  items: ActivityDetailItem[];
  waiverNotice: string | null;
} | null {
  const meta = parseActivityMeta(rawMeta);
  if (!meta) return null;
  const vertical = getActivityVertical(type);
  const items: ActivityDetailItem[] = [];

  if (vertical === "ENGLISH_CORNER") {
    if (meta.englishLevel) {
      items.push({
        icon: "🎯",
        label: locale === "en" ? "English Level" : "口语水平要求",
        value: ENGLISH_LEVEL_LABELS[meta.englishLevel][locale],
      });
    }
    if (meta.hostLanguage) {
      items.push({
        icon: "🗣️",
        label: locale === "en" ? "Language Mode" : "交流模式",
        value: HOST_LANG_LABELS[meta.hostLanguage][locale],
      });
    }
    if (meta.topic) {
      items.push({
        icon: "💬",
        label: locale === "en" ? "Session Topic" : "本期讨论主题",
        value: meta.topic,
      });
    }
    if (meta.hasNativeSpeaker !== undefined) {
      items.push({
        icon: "🌍",
        label: locale === "en" ? "Host / Facilitator" : "带队主理人",
        value: meta.hasNativeSpeaker
          ? locale === "en"
            ? "Native / Bilingual Host Included"
            : "含母语者 / 双语主理人带聊"
          : locale === "en"
            ? "Peer-Led Topic Cards"
            : "主理人话题卡破冰",
      });
    }
    if (meta.icebreakerFormat) {
      items.push({
        icon: "✨",
        label: locale === "en" ? "Format" : "破冰形式",
        value: meta.icebreakerFormat,
      });
    }
    if (items.length === 0) return null;
    return {
      heading:
        locale === "en"
          ? "🗣️ English Corner Details"
          : "🗣️ 英语角场次配置",
      items,
      waiverNotice: null,
    };
  }

  if (vertical === "CAMPING") {
    if (meta.campStyle) {
      items.push({
        icon: "⛺",
        label: locale === "en" ? "Camping Style" : "露营方式",
        value: CAMP_STYLE_LABELS[meta.campStyle][locale],
      });
    }
    if (meta.duration) {
      items.push({
        icon: "🕒",
        label: locale === "en" ? "Duration" : "活动时长",
        value: DURATION_LABELS[meta.duration][locale],
      });
    }
    if (meta.difficulty) {
      items.push({
        icon: "🥾",
        label: locale === "en" ? "Difficulty" : "难度等级",
        value: DIFFICULTY_LABELS[meta.difficulty][locale],
      });
    }
    if (meta.gearProvided !== undefined) {
      items.push({
        icon: "🎒",
        label: locale === "en" ? "Gear Included" : "装备提供",
        value: meta.gearProvided
          ? locale === "en"
            ? "Tents, tarps & chairs provided"
            : "场地提供天幕、帐篷与桌椅"
          : locale === "en"
            ? "Bring your own gear"
            : "需自备露营装备",
      });
    }
    if (meta.gearChecklist) {
      items.push({
        icon: "📋",
        label: locale === "en" ? "What to Bring" : "建议自备清单",
        value: meta.gearChecklist,
      });
    }
    if (meta.weatherPolicy) {
      items.push({
        icon: "🌦️",
        label: locale === "en" ? "Weather Backup" : "雨天预案",
        value: meta.weatherPolicy,
      });
    }
    if (items.length === 0) return null;
    return {
      heading:
        locale === "en"
          ? "⛺ Outdoor Camping Details"
          : "⛺ 户外露营行程与装备参考",
      items,
      waiverNotice:
        meta.waiverRequired !== false
          ? locale === "en"
            ? "Outdoor safety note: Please wear comfortable outdoor shoes, watch weather updates, and follow the group leader's safety guidelines."
            : "户外安全提示：请穿着舒适防滑的户外鞋服，关注天气变化，听从领队安全指引并建议自行备好户外意外险。"
          : null,
    };
  }

  if (vertical === "RUNNING") {
    if (typeof meta.distanceKm === "number") {
      items.push({
        icon: "📏",
        label: locale === "en" ? "Distance" : "跑步距离",
        value: `${meta.distanceKm} km`,
      });
    }
    if (meta.paceGroup) {
      items.push({
        icon: "⏱️",
        label: locale === "en" ? "Pace Group" : "配速分组",
        value: meta.paceGroup,
      });
    }
    if (meta.routeType) {
      items.push({
        icon: "🗺️",
        label: locale === "en" ? "Route" : "路线特色",
        value: meta.routeType,
      });
    }
    if (meta.difficulty) {
      items.push({
        icon: "💪",
        label: locale === "en" ? "Intensity" : "运动强度",
        value: DIFFICULTY_LABELS[meta.difficulty][locale],
      });
    }
    if (meta.bagDrop !== undefined) {
      items.push({
        icon: "🎒",
        label: locale === "en" ? "Bag Drop" : "存包服务",
        value: meta.bagDrop
          ? locale === "en"
            ? "Bag drop available"
            : "起点提供存包"
          : locale === "en"
            ? "Travel light (no bag drop)"
            : "轻装上阵（无存包）",
      });
    }
    if (meta.afterSocial) {
      items.push({
        icon: "☕",
        label: locale === "en" ? "Post-Run Social" : "跑后社交",
        value: meta.afterSocial,
      });
    }
    if (items.length === 0) return null;
    return {
      heading:
        locale === "en"
          ? "🏃 City Run Details"
          : "🏃 城市跑步路线与配速参考",
      items,
      waiverNotice:
        meta.waiverRequired !== false
          ? locale === "en"
            ? "Running safety note: Warm up properly before starting, run at your own comfortable pace, and stay hydrated."
            : "运动安全提示：请做好跑前热身、量力而行选择舒适配速，注意补充水分与夜间反光安全。"
          : null,
    };
  }

  return null;
}

export function getActivityQuickBadges(
  type: string,
  rawMeta: unknown,
  locale: Locale
): string[] {
  const meta = parseActivityMeta(rawMeta);
  if (!meta) return [];
  const vertical = getActivityVertical(type);
  const badges: string[] = [];

  if (vertical === "ENGLISH_CORNER") {
    if (meta.englishLevel) badges.push(ENGLISH_LEVEL_LABELS[meta.englishLevel][locale]);
    if (meta.hostLanguage) badges.push(HOST_LANG_LABELS[meta.hostLanguage][locale]);
    if (meta.topic) badges.push(meta.topic);
  } else if (vertical === "CAMPING") {
    if (meta.campStyle) badges.push(CAMP_STYLE_LABELS[meta.campStyle][locale]);
    if (meta.duration) badges.push(DURATION_LABELS[meta.duration][locale]);
    if (meta.gearProvided) badges.push(locale === "en" ? "Gear Provided" : "含露营装备");
  } else if (vertical === "RUNNING") {
    if (typeof meta.distanceKm === "number") badges.push(`${meta.distanceKm}km`);
    if (meta.paceGroup) badges.push(meta.paceGroup);
    if (meta.afterSocial) badges.push(meta.afterSocial);
  }

  return badges.slice(0, 3);
}
