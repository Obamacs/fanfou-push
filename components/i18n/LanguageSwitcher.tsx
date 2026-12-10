"use client";

import { Globe } from "lucide-react";
import { useLocale } from "./LocaleProvider";

interface LanguageSwitcherProps {
  compact?: boolean;
  tone?: "light" | "dark";
}

export function LanguageSwitcher({
  compact = false,
  tone = "light",
}: LanguageSwitcherProps) {
  const { locale, setLocale } = useLocale();

  const isDark = tone === "dark";

  return (
    <div
      role="group"
      aria-label="Language switch"
      className={
        isDark
          ? "inline-flex items-center rounded-full border border-white/15 bg-white/8 p-0.5 text-[11px]"
          : "inline-flex items-center rounded-full border border-[#e7d8d0] bg-white/90 p-0.5 text-[11px] shadow-[0_2px_8px_rgba(38,24,20,0.04)]"
      }
    >
      {!compact && (
        <span
          className={
            isDark
              ? "hidden items-center pl-2 pr-1 text-white/60 sm:inline-flex"
              : "hidden items-center pl-2 pr-1 text-[#9b847c] sm:inline-flex"
          }
        >
          <Globe className="h-3 w-3" />
        </span>
      )}
      <button
        type="button"
        onClick={() => setLocale("zh")}
        className={`rounded-full px-2 py-1 font-medium transition ${
          locale === "zh"
            ? isDark
              ? "bg-white text-[#18110f]"
              : "bg-[#18110f] text-white"
            : isDark
              ? "text-white/70 hover:text-white"
              : "text-[#7c665f] hover:text-[#1f1715]"
        }`}
      >
        中文
      </button>
      <button
        type="button"
        onClick={() => setLocale("en")}
        className={`rounded-full px-2 py-1 font-medium transition ${
          locale === "en"
            ? "bg-[#ff2442] text-white"
            : isDark
              ? "text-white/70 hover:text-white"
              : "text-[#7c665f] hover:text-[#1f1715]"
        }`}
      >
        EN
      </button>
    </div>
  );
}
