import type { Locale } from "@/lib/i18n/config";

export const AI_BOT_NAME = "小亦";
export const AI_BOT_ENGLISH = "Xiaoyi";
export const AI_BOT_ROLE = "饭否社群主理 AI";
export const AI_BOT_FULL_TITLE = `${AI_BOT_NAME} · ${AI_BOT_ROLE}`;
export const AI_BOT_SHORT_TAB = "问小亦";

export const AI_BOT_WELCOME =
  "嗨，我是小亦，饭否的社群主理 AI ✨\n无论是周四 6 人盲盒晚餐，还是同城英语角、户外露营、城市跑步、周末爬山、微醺小酌等本地聚会，以及报名方式、报名费/可退押金与现场 AA 怎么算，都可以直接问我。";

export const AI_STARTER_QUESTIONS = [
  "除了晚餐，还有英语角、露营、爬山、跑步或小酌吗？",
  "报名费、可退押金和餐费 AA 怎么算？",
  "怎么参与和报名？流程麻烦吗？",
  "女生一个人去安全吗？会尴尬吗？",
  "最近有哪些可以报名的活动？",
];

export const HERO_QUICK_PROMPTS = [
  "英语角 / 露营 / 爬山小酌",
  "报名费包含餐费吗？",
  "怎么参与和报名？",
  "女生独自去安全吗？",
];

export function getAiPersona(locale: Locale) {
  if (locale === "en") {
    return {
      name: AI_BOT_ENGLISH,
      monogram: "X",
      role: "Fanfou Community Host AI",
      fullTitle: "Xiaoyi · Fanfou Community Host AI",
      shortTab: "Ask Xiaoyi",
      welcome:
        "Hi, I'm Xiaoyi, your AI community host at Fanfou (Meal Meet) ✨\nAsk me anything about our Thursday 6-seat blind dinners, English Corners, weekend camping, city runs, hiking, or relaxed drinks nights — plus our transparent 3-part pricing and solo-friendly safety rules.",
      starterQuestions: [
        "What local activities do you host besides dinner?",
        "How do booking fee, deposit & AA split work?",
        "How do I sign up and join an event?",
        "Is it safe & comfortable to come solo?",
        "What upcoming events are open right now?",
      ],
      heroPrompts: [
        "English Corner, camping & hikes?",
        "Does booking fee include dinner?",
        "How do I join?",
        "Is it solo-friendly?",
      ],
      placeholder: "Ask Xiaoyi about dinners, English Corner, camping, hikes, fees…",
      floatingLabel: "Ask Xiaoyi AI",
      closeLabel: "Close Xiaoyi",
      footerHint: "Powered by live Fanfou event & site data",
      joinCta: "Join in 10s →",
      suggestedTitle: "Quick Questions",
      modelBadgeDeepseek: "DeepSeek V4.1 Flash · Live Data",
      modelBadgeFallback: "Fanfou Live Knowledge Base",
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
    placeholder: `问问${AI_BOT_NAME}：晚餐、英语角、露营爬山跑步小酌、押金规则…`,
    floatingLabel: `${AI_BOT_SHORT_TAB} · AI 主理`,
    closeLabel: `收起${AI_BOT_NAME}`,
    footerHint: "回答基于饭否实时站点与活动数据",
    joinCta: "手机号快捷加入 →",
    suggestedTitle: "猜你想问",
    modelBadgeDeepseek: "DeepSeek V4.1 Flash · 实时站内数据",
    modelBadgeFallback: "饭否站内知识库 · 实时同步",
  };
}
