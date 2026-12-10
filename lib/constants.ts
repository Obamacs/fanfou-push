// 活动类型 — 涵盖盲盒晚餐、英语角与户外露营/跑步等多元同城社交场景
export const EVENT_TYPES = [
  "聚餐晚宴",
  "英语角",
  "户外露营",
  "城市跑步",
  "饮品小聚",
  "运动健身",
  "文化娱乐",
  "户外探索",
  "学习分享",
  "创意手工",
  "其他",
] as const;

export const CITIES = [
  "长沙",
  "北京",
  "上海",
  "广州",
  "深圳",
  "成都",
  "杭州",
  "武汉",
  "南京",
  "宜春",
] as const;

// Xiaohongshu-inspired warm color palette
export const EVENT_TYPE_COLORS: Record<string, { bg: string; text: string; icon: string }> = {
  "聚餐晚宴": { bg: "bg-red-50",     text: "text-red-600",     icon: "🍽️" },
  "英语角":   { bg: "bg-indigo-50",  text: "text-indigo-600",  icon: "🗣️" },
  "户外露营": { bg: "bg-emerald-50", text: "text-emerald-700", icon: "⛺" },
  "城市跑步": { bg: "bg-amber-50",   text: "text-amber-700",   icon: "🏃" },
  "饮品小聚": { bg: "bg-rose-50",    text: "text-rose-600",    icon: "🍸" },
  "运动健身": { bg: "bg-orange-50",  text: "text-orange-600",  icon: "💪" },
  "文化娱乐": { bg: "bg-pink-50",    text: "text-pink-600",    icon: "🎬" },
  "户外探索": { bg: "bg-teal-50",    text: "text-teal-700",    icon: "🏕️" },
  "学习分享": { bg: "bg-sky-50",     text: "text-sky-600",     icon: "📚" },
  "创意手工": { bg: "bg-rose-50",    text: "text-rose-500",    icon: "🎨" },
  "其他":     { bg: "bg-stone-50",   text: "text-stone-600",   icon: "✨" },
};

// Xiaohongshu-inspired warm color tokens
export const COLORS = {
  bg:       "#FFFAF8",
  surface:  "#FFFFFF",
  text:     "#2D2420",
  textSecondary: "#B8A099",
  border:   "#F0E4E0",
  accent:   "#FF2442",
} as const;
