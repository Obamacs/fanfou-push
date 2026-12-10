"use client";

import Link from "next/link";
import { useState } from "react";
import { Compass, Sparkles, User, Utensils } from "lucide-react";
import { getAiPersona } from "@/lib/ai-persona";
import { useLocale } from "@/components/i18n/LocaleProvider";

interface MobileHomeTabBarProps {
  isLoggedIn: boolean;
  upcomingCount: number;
}

export function MobileHomeTabBar({
  isLoggedIn,
  upcomingCount,
}: MobileHomeTabBarProps) {
  const { locale } = useLocale();
  const persona = getAiPersona(locale);
  const [activeTab, setActiveTab] = useState<"discover" | "tables" | "ai">("discover");

  const scrollToTop = () => {
    setActiveTab("discover");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const scrollToTables = () => {
    setActiveTab("tables");
    const el = document.getElementById("tables");
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  const openAiSheet = () => {
    setActiveTab("ai");
    window.dispatchEvent(new CustomEvent("fanfou:ask-ai", { detail: {} }));
  };

  const labels =
    locale === "en"
      ? {
          discover: "Discover",
          tables: "Events",
          ai: persona.shortTab,
          account: isLoggedIn ? "Me" : "Join",
        }
      : {
          discover: "发现",
          tables: "餐桌",
          ai: persona.shortTab,
          account: isLoggedIn ? "我的" : "加入",
        };

  return (
    <nav
      aria-label={locale === "en" ? "Mobile home navigation" : "移动端首页导航"}
      className="safe-area-bottom fixed bottom-0 left-0 right-0 z-40 border-t border-[#e8d9d1]/90 bg-[#fbf7f4]/92 shadow-[0_-10px_32px_rgba(24,17,15,0.08)] backdrop-blur-2xl md:hidden"
    >
      <div className="mx-auto flex max-w-md items-center justify-around px-2 pt-1.5 pb-1.5">
        <button
          type="button"
          onClick={scrollToTop}
          className="flex flex-1 flex-col items-center justify-center gap-0.5 py-1 transition-transform active:scale-90"
        >
          <span
            className={
              activeTab === "discover"
                ? "flex h-7 w-11 items-center justify-center rounded-full bg-[#ff2442]/12 text-[#ff2442]"
                : "flex h-7 w-11 items-center justify-center rounded-full text-[#8e766e]"
            }
          >
            <Compass className="h-[19px] w-[19px]" strokeWidth={activeTab === "discover" ? 2.2 : 1.75} />
          </span>
          <span
            className={
              activeTab === "discover"
                ? "text-[10px] font-semibold text-[#ff2442]"
                : "text-[10px] font-medium text-[#8e766e]"
            }
          >
            {labels.discover}
          </span>
        </button>

        <button
          type="button"
          onClick={scrollToTables}
          className="relative flex flex-1 flex-col items-center justify-center gap-0.5 py-1 transition-transform active:scale-90"
        >
          <span
            className={
              activeTab === "tables"
                ? "relative flex h-7 w-11 items-center justify-center rounded-full bg-[#ff2442]/12 text-[#ff2442]"
                : "relative flex h-7 w-11 items-center justify-center rounded-full text-[#8e766e]"
            }
          >
            <Utensils className="h-[19px] w-[19px]" strokeWidth={activeTab === "tables" ? 2.2 : 1.75} />
            {upcomingCount > 0 && (
              <span className="absolute right-2 top-1 h-2 w-2 rounded-full bg-[#ff2442] ring-2 ring-[#fbf7f4]" />
            )}
          </span>
          <span
            className={
              activeTab === "tables"
                ? "text-[10px] font-semibold text-[#ff2442]"
                : "text-[10px] font-medium text-[#8e766e]"
            }
          >
            {labels.tables}
          </span>
        </button>

        <button
          type="button"
          onClick={openAiSheet}
          className="flex flex-1 flex-col items-center justify-center gap-0.5 py-1 transition-transform active:scale-90"
        >
          <span
            className={
              activeTab === "ai"
                ? "flex h-7 w-11 items-center justify-center rounded-full bg-[#18110f] text-white shadow-xs"
                : "flex h-7 w-11 items-center justify-center rounded-full bg-[#18110f]/90 text-[#ff8b72]"
            }
          >
            <Sparkles className="h-[18px] w-[18px]" strokeWidth={2} />
          </span>
          <span
            className={
              activeTab === "ai"
                ? "text-[10px] font-semibold text-[#1f1715]"
                : "text-[10px] font-medium text-[#6f5a53]"
            }
          >
            {labels.ai}
          </span>
        </button>

        <Link
          href={isLoggedIn ? "/dashboard" : "/register"}
          className="flex flex-1 flex-col items-center justify-center gap-0.5 py-1 transition-transform active:scale-90"
        >
          <span className="flex h-7 w-11 items-center justify-center rounded-full text-[#8e766e]">
            <User className="h-[19px] w-[19px]" strokeWidth={1.75} />
          </span>
          <span className="text-[10px] font-medium text-[#8e766e]">
            {labels.account}
          </span>
        </Link>
      </div>
    </nav>
  );
}
