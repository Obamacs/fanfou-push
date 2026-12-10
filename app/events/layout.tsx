import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { auth } from "@/lib/auth";
import { getCurrentUser } from "@/lib/get-current-user";
import { MainNav } from "@/components/layout/MainNav";
import { LanguageSwitcher } from "@/components/i18n/LanguageSwitcher";
import { getServerLocale } from "@/lib/i18n/server";

async function EventsShell() {
  const [locale, session] = await Promise.all([getServerLocale(), auth()]);
  const isEn = locale === "en";
  const user = session?.user?.id ? await getCurrentUser() : null;

  if (user && user.isActive && !user.isBanned && user.isOnboarded) {
    const userInitial =
      user.name?.[0]?.toUpperCase() ||
      session?.user?.email?.[0]?.toUpperCase() ||
      "饭";

    return (
      <MainNav
        userInitial={userInitial}
        userName={user.name || "饭否用户"}
        userCity={user.city}
      />
    );
  }

  return (
    <header className="safe-area-top sticky top-0 z-40 border-b border-[#ece0d9]/90 bg-[#fbf7f4]/88 backdrop-blur-2xl">
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-2 px-4 sm:px-6 md:h-16 lg:px-8">
        <Link href="/" className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#18110f] font-editorial text-sm font-semibold text-white shadow-xs md:hidden">
            饭
          </span>
          <div className="flex items-baseline gap-2">
            <span className="font-editorial text-xl font-semibold tracking-tight text-[#1f1715] md:text-2xl">
              {isEn ? "Fanfou" : "饭否"}
            </span>
            <span className="hidden text-[11px] font-medium uppercase tracking-[0.22em] text-[#9b847c] sm:inline">
              Meal Meet
            </span>
          </div>
        </Link>

        <nav className="hidden items-center gap-7 text-sm text-[#6f5a53] md:flex">
          <Link href="/" className="transition hover:text-[#1f1715]">
            {isEn ? "Home" : "首页"}
          </Link>
          <Link href="/events" className="font-medium text-[#ff2442]">
            {isEn ? "Events" : "活动大厅"}
          </Link>
          <Link href="/pricing" className="transition hover:text-[#1f1715]">
            {isEn ? "Pricing" : "收费说明"}
          </Link>
          <Link href="/about" className="transition hover:text-[#1f1715]">
            {isEn ? "About" : "关于饭否"}
          </Link>
        </nav>

        <div className="flex items-center gap-1.5 sm:gap-2">
          <LanguageSwitcher compact />
          {user ? (
            <Link
              href={user.isOnboarded ? "/dashboard" : "/onboarding"}
              className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#1f1715] px-4 text-xs font-medium text-white transition hover:bg-[#332622] md:h-10 md:px-5 md:text-sm"
            >
              {user.isOnboarded
                ? isEn
                  ? "Dashboard"
                  : "进入主页"
                : isEn
                  ? "Finish Setup"
                  : "继续完善资料"}
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          ) : (
            <>
              <Link
                href="/login?next=/events"
                className="rounded-full px-2.5 py-1.5 text-xs font-medium text-[#6f5a53] transition hover:bg-[#f2e7e1] hover:text-[#1f1715] md:px-3.5 md:py-2 md:text-sm"
              >
                {isEn ? "Log in" : "登录"}
              </Link>
              <Link
                href="/register"
                className="inline-flex h-9 items-center gap-1 rounded-full bg-[#ff2442] px-3.5 text-xs font-medium text-white shadow-[0_8px_22px_rgba(255,36,66,0.24)] transition hover:bg-[#e41d39] md:h-10 md:px-5 md:text-sm"
              >
                {isEn ? "Join" : "手机号加入"}
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}

export default async function EventsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-[#fbf7f4] pb-[calc(4.75rem+env(safe-area-inset-bottom,0px))] md:pb-0">
      <EventsShell />
      <main>{children}</main>
    </div>
  );
}
