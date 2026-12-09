"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  CalendarDays,
  ClipboardList,
  CreditCard,
  Flag,
  LayoutDashboard,
  LogOut,
  Mail,
  Menu,
  Plus,
  Settings,
  Sparkles,
  Tags,
  Ticket,
  Users,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { signOutAction } from "@/app/actions/auth";

const ALL_NAV_ITEMS = [
  { href: "/admin", label: "仪表板", icon: LayoutDashboard, exact: true },
  { href: "/admin/events", label: "活动", icon: CalendarDays },
  { href: "/admin/orders", label: "订单核对", icon: CreditCard },
  { href: "/admin/broadcast", label: "群发邮件", icon: Mail },
  { href: "/admin/users", label: "用户", icon: Users },
  { href: "/admin/invites", label: "邀请管理", icon: Ticket },
  { href: "/admin/matchmaking", label: "分桌引擎", icon: Sparkles },
  { href: "/admin/questionnaire", label: "问卷管理", icon: ClipboardList },
  { href: "/admin/interests", label: "兴趣管理", icon: Tags },
  { href: "/admin/reports", label: "举报", icon: Flag },
  { href: "/admin/statistics", label: "统计", icon: BarChart3 },
  { href: "/admin/settings", label: "设置", icon: Settings },
];

const MOBILE_PRIMARY_TABS = ALL_NAV_ITEMS.slice(0, 4);

interface AdminNavLinksProps {
  adminEmail?: string | null;
}

export function AdminNavLinks({ adminEmail }: AdminNavLinksProps) {
  const pathname = usePathname();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const isActive = (href: string, exact?: boolean) =>
    exact
      ? pathname === href
      : pathname === href || pathname.startsWith(`${href}/`);

  const activeItem =
    ALL_NAV_ITEMS.find((item) => isActive(item.href, item.exact)) ??
    ALL_NAV_ITEMS[0];

  return (
    <>
      {/* Desktop Admin Navigation Bar */}
      <nav className="sticky top-0 z-40 hidden border-b border-[#2D1E1A] bg-[#1A1311]/95 backdrop-blur-xl lg:block">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-6 lg:px-8">
          <Link
            href="/admin"
            prefetch={false}
            className="flex shrink-0 items-center gap-2.5"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#FF2442] font-editorial text-sm font-semibold text-white">
              饭
            </span>
            <span className="text-lg font-bold tracking-tight text-white">
              饭否 Admin
            </span>
          </Link>

          <div className="no-scrollbar flex items-center gap-4 overflow-x-auto text-sm">
            {ALL_NAV_ITEMS.map((item) => {
              const active = isActive(item.href, item.exact);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  prefetch={false}
                  className={
                    active
                      ? "shrink-0 font-semibold text-[#ff2442] transition-colors hover:text-[#ff6b5f]"
                      : "shrink-0 font-medium text-[#b8a099] transition-colors hover:text-white"
                  }
                >
                  {item.label}
                </Link>
              );
            })}
          </div>

          <div className="flex shrink-0 items-center gap-3 border-l border-[#2D1E1A] pl-4">
            {adminEmail && (
              <span className="hidden max-w-[150px] truncate text-xs text-[#B8A099] xl:inline">
                {adminEmail}
              </span>
            )}
            <form action={signOutAction}>
              <Button
                type="submit"
                variant="ghost"
                size="sm"
                className="text-[#B8A099] hover:bg-white/10 hover:text-white"
              >
                退出
              </Button>
            </form>
          </div>
        </div>
      </nav>

      {/* Mobile / iPhone Admin Top Header */}
      <header className="safe-area-top sticky top-0 z-40 border-b border-[#2D1E1A] bg-[#1A1311]/92 backdrop-blur-2xl lg:hidden">
        <div className="flex h-14 items-center justify-between px-4">
          <Link
            href="/admin"
            prefetch={false}
            className="flex items-center gap-2.5 active:scale-95 transition-transform"
          >
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#FF2442] font-editorial text-xs font-semibold text-white">
              饭
            </span>
            <div>
              <p className="text-sm font-semibold leading-tight text-white">
                {activeItem.label}
              </p>
              <p className="text-[10px] tracking-wider text-[#9c847d]">
                饭否掌上管理台
              </p>
            </div>
          </Link>

          <div className="flex items-center gap-2">
            <Link
              href="/admin/events/create"
              prefetch={false}
              className="inline-flex h-8 items-center gap-1 rounded-full bg-[#FF2442] px-3 text-xs font-semibold text-white shadow-sm active:scale-95 transition-transform"
            >
              <Plus className="h-3.5 w-3.5" />
              发活动
            </Link>
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="打开管理菜单"
              className="flex h-8 w-8 items-center justify-center rounded-full border border-[#3a2722] bg-[#241918] text-[#e8d6d0] active:scale-95 transition-transform"
            >
              <Menu className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Mobile / iPhone Bottom 5-Tab Ops Bar */}
      <nav
        aria-label="后台移动端导航"
        className="safe-area-bottom fixed bottom-0 left-0 right-0 z-40 border-t border-[#2D1E1A] bg-[#1A1311]/95 shadow-[0_-12px_32px_rgba(0,0,0,0.45)] backdrop-blur-2xl lg:hidden"
      >
        <div className="mx-auto flex max-w-md items-center justify-around px-1.5 pt-1.5 pb-1.5">
          {MOBILE_PRIMARY_TABS.map(({ href, label, icon: Icon, exact }) => {
            const active = isActive(href, exact);
            return (
              <Link
                key={href}
                href={href}
                prefetch={false}
                className="flex flex-1 flex-col items-center justify-center gap-0.5 py-1 active:scale-90 transition-transform"
              >
                <span
                  className={
                    active
                      ? "flex h-7 w-11 items-center justify-center rounded-full bg-[#FF2442]/20 text-[#FF4D63]"
                      : "flex h-7 w-11 items-center justify-center rounded-full text-[#9c847d]"
                  }
                >
                  <Icon className="h-[18px] w-[18px]" strokeWidth={active ? 2.2 : 1.75} />
                </span>
                <span
                  className={
                    active
                      ? "text-[10px] font-semibold text-[#FF4D63]"
                      : "text-[10px] font-medium text-[#9c847d]"
                  }
                >
                  {label}
                </span>
              </Link>
            );
          })}

          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="flex flex-1 flex-col items-center justify-center gap-0.5 py-1 active:scale-90 transition-transform"
          >
            <span
              className={
                drawerOpen
                  ? "flex h-7 w-11 items-center justify-center rounded-full bg-white/15 text-white"
                  : "flex h-7 w-11 items-center justify-center rounded-full text-[#9c847d]"
              }
            >
              <Menu className="h-[18px] w-[18px]" />
            </span>
            <span className="text-[10px] font-medium text-[#9c847d]">更多</span>
          </button>
        </div>
      </nav>

      {/* Mobile Full Modules Bottom Sheet Drawer */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end bg-black/65 backdrop-blur-[2px] lg:hidden"
          onClick={() => setDrawerOpen(false)}
        >
          <div
            className="safe-area-bottom w-full rounded-t-[28px] border-t border-[#3a2722] bg-[#1A1311] px-5 pt-3 pb-6 text-white shadow-2xl animate-slide-in"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex justify-center">
              <span className="h-1 w-10 rounded-full bg-white/20" />
            </div>

            <div className="mb-4 flex items-center justify-between">
              <div>
                <p className="text-base font-semibold text-white">全部管理模块</p>
                {adminEmail && (
                  <p className="text-xs text-[#9c847d]">{adminEmail}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="rounded-full p-2 text-[#9c847d] hover:bg-white/10 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              {ALL_NAV_ITEMS.map(({ href, label, icon: Icon, exact }) => {
                const active = isActive(href, exact);
                return (
                  <Link
                    key={href}
                    href={href}
                    prefetch={false}
                    onClick={() => setDrawerOpen(false)}
                    className={
                      active
                        ? "flex flex-col items-center gap-1.5 rounded-2xl border border-[#FF2442]/40 bg-[#FF2442]/15 p-3 text-[#FF4D63]"
                        : "flex flex-col items-center gap-1.5 rounded-2xl border border-[#2D1E1A] bg-[#241918] p-3 text-[#d7c4bd] active:scale-95 transition-transform"
                    }
                  >
                    <Icon className="h-5 w-5" />
                    <span className="text-xs font-medium">{label}</span>
                  </Link>
                );
              })}
            </div>

            <div className="mt-5 flex items-center justify-between gap-3 border-t border-[#2D1E1A] pt-4">
              <Link
                href="/"
                onClick={() => setDrawerOpen(false)}
                className="flex-1 rounded-full border border-[#3a2722] bg-[#241918] py-2.5 text-center text-xs font-medium text-[#e5d5cf]"
              >
                返回前台首页
              </Link>
              <form action={signOutAction} className="flex-1">
                <button
                  type="submit"
                  className="flex w-full items-center justify-center gap-1.5 rounded-full border border-red-500/30 bg-red-500/10 py-2.5 text-xs font-medium text-[#FF4D63]"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  退出登录
                </button>
              </form>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
