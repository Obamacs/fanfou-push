"use client";

import { Sparkles } from "lucide-react";
import { getAiPersona } from "@/lib/ai-persona";
import { useLocale } from "@/components/i18n/LocaleProvider";

export function HeroQuickAsk() {
  const { locale } = useLocale();
  const persona = getAiPersona(locale);

  const triggerAsk = (question: string) => {
    window.dispatchEvent(
      new CustomEvent("fanfou:ask-ai", { detail: { question } })
    );
  };

  return (
    <div className="mt-6 md:mt-8 md:border-t md:border-[#eadcd4] md:pt-5">
      <div className="mb-2 flex items-center gap-1.5 text-[11px] font-medium tracking-wide text-[#8b7a74] md:hidden">
        <Sparkles className="h-3.5 w-3.5 text-[#ff2442]" />
        <span>
          {locale === "en"
            ? `Ask ${persona.name} (AI Host)`
            : `问问主理 AI「${persona.name}」`}
        </span>
      </div>
      <div className="no-scrollbar -mx-5 flex flex-nowrap items-center gap-2 overflow-x-auto px-5 pb-1 md:mx-0 md:flex-wrap md:overflow-visible md:px-0 md:pb-0">
        <span className="hidden items-center gap-1.5 text-xs font-medium text-[#8d746d] md:inline-flex">
          <Sparkles className="h-3.5 w-3.5 text-[#ff2442]" />
          {locale === "en"
            ? `Ask ${persona.name} (AI Host):`
            : `问问主理 AI「${persona.name}」：`}
        </span>
        {persona.heroPrompts.map((prompt) => (
          <button
            key={prompt}
            type="button"
            onClick={() => triggerAsk(prompt)}
            className="shrink-0 whitespace-nowrap rounded-full border border-black/[0.08] bg-white px-3.5 py-1.5 text-xs font-medium text-[#3d3330] shadow-[0_1px_4px_rgba(0,0,0,0.03)] transition active:scale-95 hover:border-[#ff2442]/45 hover:bg-[#fff5f3] hover:text-[#ff2442] md:py-1"
          >
            {prompt}
          </button>
        ))}
      </div>
    </div>
  );
}
