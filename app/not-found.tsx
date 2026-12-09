import Link from "next/link";
import { ArrowRight, Compass, Utensils } from "lucide-react";

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col bg-[#fbf7f4] text-[#1f1715]">
      <header className="border-b border-[#ece0d9] bg-[#fbf7f4]/90 backdrop-blur-xl">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <Link href="/" className="flex items-baseline gap-2">
            <span className="font-editorial text-xl font-semibold text-[#1f1715]">
              饭否
            </span>
            <span className="text-[11px] font-medium uppercase tracking-[0.22em] text-[#9b847c]">
              Meal Meet
            </span>
          </Link>
          <div className="flex items-center gap-4 text-xs text-[#6f5a53] sm:text-sm">
            <Link href="/" className="hover:text-[#1f1715]">
              首页
            </Link>
            <Link href="/events" className="hover:text-[#1f1715]">
              活动大厅
            </Link>
            <Link href="/pricing" className="hover:text-[#1f1715]">
              收费说明
            </Link>
          </div>
        </div>
      </header>

      <main className="flex flex-1 items-center justify-center px-4 py-20">
        <div className="max-w-md text-center">
          <div className="mx-auto mb-6 flex h-16 w-16 items-center justify-center rounded-2xl bg-[#18110f] text-[#ff8b72] shadow-md">
            <Utensils className="h-7 w-7" />
          </div>
          <p className="text-xs font-semibold uppercase tracking-[0.24em] text-[#ff2442]">
            404 · Table Not Found
          </p>
          <h1 className="font-editorial mt-3 text-3xl font-semibold text-[#1f1715] sm:text-4xl">
            这一桌好像已经收席了
          </h1>
          <p className="mt-3 text-sm leading-7 text-[#755f58]">
            你访问的页面可能已移动或不存在。去首页或活动大厅看看本周正在开放报名的周四盲盒晚餐吧。
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <Link
              href="/"
              className="inline-flex h-11 items-center gap-2 rounded-full bg-[#1f1715] px-6 text-sm font-medium text-white transition hover:bg-[#332622]"
            >
              <Compass className="h-4 w-4" />
              返回首页
            </Link>
            <Link
              href="/events"
              className="inline-flex h-11 items-center gap-2 rounded-full bg-[#ff2442] px-6 text-sm font-medium text-white shadow-sm transition hover:bg-[#e11c38]"
            >
              逛逛活动大厅
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
