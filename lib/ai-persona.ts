import type { Locale } from "@/lib/i18n/config";

export const AI_BOT_NAME = "小亦";
export const AI_BOT_ENGLISH = "Xiaoyi";
export const AI_BOT_ROLE = "饭否社群主理人";
export const AI_BOT_FULL_TITLE = `${AI_BOT_NAME} · ${AI_BOT_ROLE}`;
export const AI_BOT_SHORT_TAB = "问小亦";

export const AI_BOT_WELCOME =
  "哈喽，我是小亦，平时在饭否帮大家攒周四的 6 人盲盒晚餐，周末也常约英语角、露营、爬山、跑步和晚上小酌。\n想了解怎么报名、费用押金怎么算，或者一个人来会不会尴尬，直接像跟朋友聊天一样问我就好。";

export const AI_STARTER_QUESTIONS = [
  "除了吃饭，还有英语角、露营、爬山、跑步和小酌吗？",
  "报名费、押金和餐费 AA 到底怎么算？",
  "第一次来怎么报名，麻烦吗？",
  "女生一个人去会不会很尴尬？",
  "最近有哪些局可以报？",
];

export const HERO_QUICK_PROMPTS = [
  "英语角 / 露营 / 爬山小酌",
  "报名费包含餐费吗？",
  "第一次来怎么报名？",
  "一个人去会尴尬吗？",
];

export function getAiPersona(locale: Locale) {
  if (locale === "en") {
    return {
      name: AI_BOT_ENGLISH,
      monogram: "X",
      role: "Fanfou Community Host",
      fullTitle: "Xiaoyi · Fanfou Community Host",
      shortTab: "Ask Xiaoyi",
      welcome:
        "Hey, I'm Xiaoyi — I help host our Thursday 6-person blind dinners, plus local English Corners, weekend camping, hikes, runs, and chill drinks nights.\nAsk me anything about signing up, how fees and deposits work, or coming solo.",
      starterQuestions: [
        "What else do you host besides dinner?",
        "Does the booking fee include dinner?",
        "How do I join my first meetup?",
        "Is it awkward if I come alone?",
        "What's open this week?",
      ],
      heroPrompts: [
        "English Corner, camping & hikes?",
        "Does booking fee include dinner?",
        "How do I join?",
        "Is it awkward solo?",
      ],
      placeholder: "Chat with Xiaoyi about dinners, hikes, drinks, fees…",
      floatingLabel: "Chat with Xiaoyi",
      closeLabel: "Close Xiaoyi",
      footerHint: "Synced with live Fanfou events & info",
      joinCta: "Join in 10s →",
      suggestedTitle: "Quick Questions",
      modelBadgeDeepseek: "Online · Live Event Data",
      modelBadgeFallback: "Online · Live Event Data",
    };
  }

  return {
    name: AI_BOT_NAME,
    monogram: "亦",
    role: AI_BOT_ROLE,
    fullTitle: AI_BOT_FULL_TITLE,
    shortTab: AI_BOT_SHORT_TAB,
    welcome: AI_BOT_WELCOME,
    starterQuestions: AI_STARTER_QUESTIONS,
    heroPrompts: HERO_QUICK_PROMPTS,
    placeholder: `跟${AI_BOT_NAME}聊聊：晚餐、英语角、露营爬山小酌、费用押金…`,
    floatingLabel: `${AI_BOT_SHORT_TAB} · 社群主理`,
    closeLabel: `收起${AI_BOT_NAME}`,
    footerHint: "实时同步饭否活动与站内信息",
    joinCta: "手机号快捷加入 →",
    suggestedTitle: "大家常问",
    modelBadgeDeepseek: "在线 · 实时同步活动",
    modelBadgeFallback: "在线 · 实时同步活动",
  };
}
