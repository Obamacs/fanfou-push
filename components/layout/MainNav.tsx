"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Calendar,
  Heart,
  Home,
  LogOut,
  MessageCircle,
  Sparkles,
  User,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { signOutAction } from "@/app/actions/auth";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { LanguageSwitcher } from "@/components/i18n/LanguageSwitcher";
import { localizeCity } from "@/lib/i18n/config";

interface MainNavProps {
  userInitial: string;
  userName: string;
  userCity?: string | null;
}

export function MainNav({ userInitial, userName, userCity }: MainNavProps) {
  const pathname = usePathname();
  const { locale } = useLocale();
  const isEn = locale === "en";

  const navItems = isEn
    ? [
        { href: "/dashboard", icon: Home, label: "Home", title: "Dashboard" },
        { href: "/events", icon: Calendar, label: "Events", title: "Explore Events" },
        { href: "/match", icon: Heart, label: "Match", title: "Matching" },
        { href: "/messages", icon: MessageCircle, label: "Inbox", title: "Messages" },
        { href: "/profile", icon: User, label: "Me", title: "Profile" },
      ]
    : [
        { href: "/dashboard", icon: Home, label: "首页", title: "今日餐桌" },
        { href: "/events", icon: Calendar, label: "活动", title: "探索活动" },
        { href: "/match", icon: Heart, label: "匹配", title: "同频匹配" },
        { href: "/messages", icon: MessageCircle, label: "消息", title: "站内消息" },
        { href: "/profile", icon: User, label: "我的", title: "个人主页" },
      ];

  const isActive = (href: string) =>
    pathname === href || pathname.startsWith(`${href}/`);

  const activeItem =
    navItems.find((item) => isActive(item.href)) ?? navItems[0];

  return (
    <>
      {/* Desktop Web Editorial Header */}
      <nav className="sticky top-0 z-40 hidden border-b border-[#ece0d9]/90 bg-[#fbf7f4]/85 shadow-[0_8px_30px_rgba(38,24,20,0.04)] backdrop-blur-xl md:block">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-4">
            <Link href="/dashboard" className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#18110f] font-editorial text-sm font-semibold text-white shadow-xs">
                饭
              </span>
              <div className="flex items-baseline gap-2">
                <span className="font-editorial text-xl font-semibold tracking-tight text-[#1f1715]">
                  {isEn ? "Fanfou" : "饭否"}
                </span>
                <span className="text-[10px] font-medium uppercase tracking-[0.22em] text-[#9b847c]">
                  Meal Meet
                </span>
              </div>
            </Link>
          </div>

          <div className="flex items-center rounded-full border border-[#eadbd4] bg-white/85 p-1 shadow-[0_2px_12px_rgba(38,24,20,0.03)]">
            {navItems.map((item) => {
              const active = isActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  prefetch={false}
                  className={
                    active
                      ? "rounded-full bg-[#18110f] px-4 py-1.5 text-[13px] font-medium text-white shadow-xs transition-all"
                      : "rounded-full px-4 py-1.5 text-[13px] font-medium text-[#7b655e] transition-colors hover:bg-[#fbf7f4] hover:text-[#1f1715]"
                  }
                >
                  {item.label}
                </Link>
              );
            })}
          </div>

          <div className="flex items-center gap-2.5">
            <LanguageSwitcher />
            <Link
              href="/"
              className="hidden items-center gap-1 rounded-full border border-[#eadbd4] bg-white/80 px-3 py-1.5 text-xs font-medium text-[#6f5a53] transition hover:border-[#ff2442]/40 hover:text-[#ff2442] lg:inline-flex"
            >
              <Sparkles className="h-3.5 w-3.5 text-[#ff2442]" />
              {isEn ? "Home" : "品牌首页"}
            </Link>
            <Link
              href="/profile"
              title={userName}
              className="flex h-9 w-9 items-center justify-center rounded-full bg-[#ff2442]/10 text-xs font-semibold text-[#ff2442] ring-1 ring-[#ff2442]/15 transition hover:bg-[#ff2442]/15"
            >
              {userInitial}
            </Link>
            <form action={signOutAction}>
              <Button
                type="submit"
                variant="ghost"
                size="sm"
                className="rounded-full text-[13px] text-[#8f7772] hover:bg-[#f2e7e1] hover:text-[#1f1715]"
              >
                <LogOut className="mr-1.5 h-4 w-4" />
                {isEn ? "Sign Out" : "退出"}
              </Button>
            </form>
          </div>
        </div>
      </nav>

      {/* Mobile / iPhone Native App Top Bar */}
      <header className="safe-area-top sticky top-0 z-40 border-b border-[#ece0d9]/80 bg-[#fbf7f4]/88 backdrop-blur-2xl md:hidden">
        <div className="flex h-13 items-center justify-between px-4">
          <Link href="/" className="flex items-center gap-2 active:scale-95 transition-transform">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#18110f] font-editorial text-xs font-semibold text-white">
              饭
            </span>
            <span className="font-editorial text-base font-semibold tracking-tight text-[#1f1715]">
              {activeItem.title}
            </span>
          </Link>

          <div className="flex items-center gap-2">
            <LanguageSwitcher compact />
            {userCity && (
              <span className="hidden rounded-full border border-[#eadbd4] bg-white/90 px-2.5 py-1 text-[11px] font-medium text-[#6f5a53] sm:inline">
                {localizeCity(userCity, locale)}
              </span>
            )}
            <Link
              href="/profile"
              className="flex h-8 w-8 items-center justify-center rounded-full bg-[#18110f] text-xs font-semibold text-white shadow-xs active:scale-95 transition-transform"
            >
              {userInitial}
            </Link>
          </div>
        </div>
      </header>

      {/* Mobile / iPhone Native Frosted Bottom Tab Bar */}
      <nav
        aria-label={isEn ? "Main navigation" : "主导航"}
        className="safe-area-bottom fixed bottom-0 left-0 right-0 z-40 border-t border-[#e8d9d1]/90 bg-[#fbf7f4]/92 shadow-[0_-10px_32px_rgba(24,17,15,0.08)] backdrop-blur-2xl md:hidden"
      >
        <div className="mx-auto flex max-w-md items-center justify-around px-2 pt-1.5 pb-1.5">
          {navItems.map(({ href, icon: Icon, label }) => {
            const active = isActive(href);
            return (
              <Link
                key={href}
                href={href}
                prefetch={false}
                className="relative flex min-w-[56px] flex-1 flex-col items-center justify-center gap-0.5 py-1 transition-transform active:scale-90"
              >
                <span
                  className={
                    active
                      ? "flex h-7 w-11 items-center justify-center rounded-full bg-[#ff2442]/12 text-[#ff2442] transition-colors"
                      : "flex h-7 w-11 items-center justify-center rounded-full text-[#8e766e] transition-colors"
                  }
                >
                  <Icon
                    className="h-[19px] w-[19px]"
                    strokeWidth={active ? 2.2 : 1.75}
                  />
                </span>
                <span
                  className={
                    active
                      ? "text-[10px] font-semibold tracking-wide text-[#ff2442]"
                      : "text-[10px] font-medium text-[#8e766e]"
                  }
                >
                  {label}
                </span>
              </Link>
            );
          })}
        </div>
      </nav>
    </>
  );
}
