"use client";

import { Sparkles } from "lucide-react";
import { AI_BOT_NAME, HERO_QUICK_PROMPTS } from "@/lib/ai-persona";

export function HeroQuickAsk() {
  const triggerAsk = (question: string) => {
    window.dispatchEvent(
      new CustomEvent("fanfou:ask-ai", { detail: { question } })
    );
  };

  return (
    <div className="mt-8 border-t border-[#eadcd4] pt-5">
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#8d746d]">
          <Sparkles className="h-3.5 w-3.5 text-[#ff2442]" />
          问问主理 AI「{AI_BOT_NAME}」：
        </span>
        {HERO_QUICK_PROMPTS.map((prompt) => (
          <button
            key={prompt}
            type="button"
            onClick={() => triggerAsk(prompt)}
            className="rounded-full border border-[#e7d8d0] bg-white/85 px-3 py-1 text-xs text-[#4b3a35] transition hover:border-[#ff2442]/50 hover:bg-[#fff3f1] hover:text-[#ff2442]"
          >
            {prompt}
          </button>
        ))}
      </div>
    </div>
  );
}
