export type Locale = "zh" | "en";

export const DEFAULT_LOCALE: Locale = "zh";
export const LOCALE_COOKIE_NAME = "fanfou_locale";

export function normalizeLocale(value: string | null | undefined): Locale {
  if (!value) return DEFAULT_LOCALE;
  const lower = value.trim().toLowerCase();
  if (lower === "en" || lower.startsWith("en-")) return "en";
  return "zh";
}

export const CITY_EN_MAP: Record<string, string> = {
  长沙: "Changsha",
  北京: "Beijing",
  上海: "Shanghai",
  广州: "Guangzhou",
  深圳: "Shenzhen",
  成都: "Chengdu",
  杭州: "Hangzhou",
  武汉: "Wuhan",
  南京: "Nanjing",
  宜春: "Yichun",
};

export const EVENT_TYPE_EN_MAP: Record<string, string> = {
  聚餐晚宴: "Dinner Club",
  英语角: "English Corner",
  户外露营: "Outdoor Camping",
  城市跑步: "City Running",
  饮品小聚: "After Drinks",
  运动健身: "Wellness & Sports",
  文化娱乐: "Culture & Arts",
  户外探索: "Outdoor Exploration",
  学习分享: "Talks & Learning",
  创意手工: "Creative Crafts",
  其他: "Social Meetup",
  POOL: "Blind Dinner",
};

const TAG_EN_MAP: Record<string, string> = {
  "经济实惠 (￥50-100/人)": "Casual (¥50–100 / person)",
  "中端品质 (￥100-200/人)": "Mid-range (¥100–200 / person)",
  "轻奢小资 (￥200-350/人)": "Upscale (¥200–350 / person)",
  "高端奢华 (￥350+/人)": "Fine Dining (¥350+ / person)",
  "香辣湘菜/川菜": "Hunan / Sichuan Cuisine",
  "清淡粤菜/江浙菜": "Cantonese / Light Cuisine",
  "日韩料理/烤肉": "Japanese / Korean / BBQ",
  "西餐/融合餐酒馆": "Western / Bistro",
  "火锅/串串": "Hotpot",
  不辣: "Non-Spicy",
  微辣: "Mild Spicy",
  中辣: "Medium Spicy",
  特辣: "Extra Spicy",
  自由饮酒: "Drinks Optional",
  无酒精: "Alcohol-Free",
  轻度微醺: "Light Drinks",
  微醺小酌: "Casual Drinks",
};

export function localizeCity(city: string, locale: Locale): string {
  if (locale === "zh") return city;
  return CITY_EN_MAP[city] || city;
}

export function localizeEventType(type: string, locale: Locale): string {
  if (locale === "zh") return type;
  return EVENT_TYPE_EN_MAP[type] || type;
}

export function localizeDiningTag(tag: string | null | undefined, locale: Locale): string {
  if (!tag) return "";
  if (locale === "zh") return tag;
  return TAG_EN_MAP[tag] || tag;
}

export function formatEventDateLabel(date: Date | string, locale: Locale): string {
  const dt = typeof date === "string" ? new Date(date) : date;
  if (locale === "en") {
    return new Intl.DateTimeFormat("en-US", {
      month: "short",
      day: "numeric",
      weekday: "short",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
      timeZone: "Asia/Shanghai",
    }).format(dt);
  }
  return new Intl.DateTimeFormat("zh-CN", {
    month: "short",
    day: "numeric",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Shanghai",
  }).format(dt);
}
