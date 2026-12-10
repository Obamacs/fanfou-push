import type { Locale } from "@/lib/i18n/config";

export const AI_BOT_NAME = "晚晚";
export const AI_BOT_ENGLISH = "Wanwan";
export const AI_BOT_ROLE = "饭否餐桌主理 AI";
export const AI_BOT_FULL_TITLE = `${AI_BOT_NAME} · ${AI_BOT_ROLE}`;
export const AI_BOT_SHORT_TAB = "问晚晚";

export const AI_BOT_WELCOME =
  "嗨，我是晚晚，饭否的餐桌主理 AI ✨\n无论你想了解怎么报名参加、报名费/可退押金和现场餐费 AA 怎么区分，还是女生一个人去安不安全、英语角和户外活动怎么玩，都可以直接问我。";

export const AI_STARTER_QUESTIONS = [
  "报名费、可退押金和餐费 AA 怎么算？",
  "怎么参与和报名？流程麻烦吗？",
  "女生一个人去安全吗？会尴尬吗？",
  "最近有哪些可以报名的活动？",
  "临时有事能取消或退押金吗？",
];

export const HERO_QUICK_PROMPTS = [
  "报名费包含餐费吗？",
  "怎么参与和报名？",
  "女生独自去安全吗？",
  "最近有哪些活动？",
];

export function getAiPersona(locale: Locale) {
  if (locale === "en") {
    return {
      name: AI_BOT_ENGLISH,
      monogram: "W",
      role: "Fanfou Table Host AI",
      fullTitle: "Wanwan · Fanfou Table Host AI",
      shortTab: "Ask AI",
      welcome:
        "Hi, I'm Wanwan, your AI host at Fanfou (Meal Meet) ✨\nAsk me anything about how to join Thursday blind dinners, English Corners, or outdoor camping & city runs — including our transparent 3-part pricing (service fee, refundable deposit, and AA bill split) and solo-friendly safety rules.",
      starterQuestions: [
        "How do booking fee, deposit & AA split work?",
        "How do I sign up and join an event?",
        "Is it safe & comfortable to come solo?",
        "What upcoming events are open right now?",
        "What if I need to cancel or can't make it?",
      ],
      heroPrompts: [
        "Does the booking fee include dinner?",
        "How do I join?",
        "Is it solo-friendly?",
        "Upcoming events?",
      ],
      placeholder: "Ask Wanwan about events, fees, refundable deposit, safety…",
      floatingLabel: "Ask Wanwan AI",
      closeLabel: "Close Wanwan",
      footerHint: "Powered by live Fanfou event & site data",
      joinCta: "Join in 10s →",
      suggestedTitle: "Quick Questions",
      modelBadgeDeepseek: "DeepSeek V4.1 Flash · Live Data",
      modelBadgeFallback: "Fanfou Live Knowledge Base",
    };
  }

  return {
    name: AI_BOT_NAME,
    monogram: "晚",
    role: AI_BOT_ROLE,
    fullTitle: AI_BOT_FULL_TITLE,
    shortTab: AI_BOT_SHORT_TAB,
    welcome: AI_BOT_WELCOME,
    starterQuestions: AI_STARTER_QUESTIONS,
    heroPrompts: HERO_QUICK_PROMPTS,
    placeholder: `问问${AI_BOT_NAME}：怎么报名、押金退不退、餐费 AA、女生安全…`,
    floatingLabel: `${AI_BOT_SHORT_TAB} · AI 主理`,
    closeLabel: `收起${AI_BOT_NAME}`,
    footerHint: "回答基于饭否实时站点与活动数据",
    joinCta: "手机号快捷加入 →",
    suggestedTitle: "猜你想问",
    modelBadgeDeepseek: "DeepSeek V4.1 Flash · 实时站内数据",
    modelBadgeFallback: "饭否站内知识库 · 实时同步",
  };
}
