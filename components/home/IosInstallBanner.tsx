"use client";

import { useEffect, useState } from "react";
import { Share, X } from "lucide-react";

const DISMISS_KEY = "fanfou_ios_install_dismissed_v1";

export function IosInstallBanner() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const ua = window.navigator.userAgent;
    const isIos = /iPhone|iPad|iPod/i.test(ua);
    const isStandalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      Boolean((window.navigator as Navigator & { standalone?: boolean }).standalone);
    const dismissed = window.localStorage.getItem(DISMISS_KEY) === "1";

    if (isIos && !isStandalone && !dismissed) {
      const timer = setTimeout(() => setVisible(true), 1200);
      return () => clearTimeout(timer);
    }
  }, []);

  const handleDismiss = () => {
    setVisible(false);
    try {
      window.localStorage.setItem(DISMISS_KEY, "1");
    } catch {
      // Ignore storage failures
    }
  };

  if (!visible) return null;

  return (
    <div className="mx-4 mt-4 rounded-2xl border border-[#e7d8d0] bg-[#18110f] px-4 py-3 text-white shadow-[0_14px_34px_rgba(24,17,15,0.18)] md:hidden">
      <div className="flex items-start gap-3">
        <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white/10 text-[#ff8b72]">
          <Share className="h-4 w-4" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold tracking-wide text-white">
            添加到 iPhone 主屏幕，像原生 App 一样打开
          </p>
          <p className="mt-0.5 text-[11px] leading-5 text-[#cbb8b0]">
            点击 Safari 底部「分享」按钮，再选择「添加到主屏幕」即可全屏体验饭否。
          </p>
        </div>
        <button
          type="button"
          onClick={handleDismiss}
          aria-label="关闭提示"
          className="rounded-full p-1 text-[#b8a29a] transition hover:bg-white/10 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
