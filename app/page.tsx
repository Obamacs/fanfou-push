import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  Clock,
  Lock,
  MapPin,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Users,
  Utensils,
} from "lucide-react";
import { auth } from "@/lib/auth";
import { CITIES } from "@/lib/constants";
import { getCachedHeroImageUrl } from "@/lib/cached-queries";
import { getCachedSiteKnowledge } from "@/lib/site-knowledge";
import { AiConcierge } from "@/components/home/AiConcierge";
import { HeroQuickAsk } from "@/components/home/HeroQuickAsk";
import { MobileHomeTabBar } from "@/components/home/MobileHomeTabBar";
import { IosInstallBanner } from "@/components/home/IosInstallBanner";
import { LanguageSwitcher } from "@/components/i18n/LanguageSwitcher";
import { getAiPersona } from "@/lib/ai-persona";
import { getServerLocale } from "@/lib/i18n/server";
import {
  formatEventDateLabel,
  localizeCity,
  localizeDiningTag,
  localizeEventType,
} from "@/lib/i18n/config";
import { getActivityQuickBadges } from "@/lib/activity-types";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [locale, session, heroSrc, siteData] = await Promise.all([
    getServerLocale(),
    auth(),
    getCachedHeroImageUrl(),
    getCachedSiteKnowledge(),
  ]);

  const isEn = locale === "en";
  const persona = getAiPersona(locale);
  const isLoggedIn = Boolean(session?.user?.id);
  const { stats, activeCities, upcomingEvents, recentCompletedEvents, interests } =
    siteData.homepage;
  const activeCitySet = new Set(activeCities.map((c) => c.city));
  const featuredEvent = upcomingEvents[0] ?? null;

  const atmosphereCards = isEn
    ? [
        {
          tag: "01 · DINNER CLUB",
          title: "Thursday Blind Dinner",
          subtitle: "6 strangers around one warm table. Mystery venue unlocks 24h prior.",
          image: "/dinner-event.jpg",
        },
        {
          tag: "02 · ENGLISH CORNER",
          title: "English Corner & Café",
          subtitle: "Relaxed bilingual & English-only conversations with curated topic cards.",
          image: "/drinks-event.jpg",
        },
        {
          tag: "03 · OUTDOOR CAMPING",
          title: "Weekend Glamping",
          subtitle: "Escape the city into nature — tents, coffee & campfires ready for beginners.",
          image: "/art-event.jpg",
        },
        {
          tag: "04 · CITY RUNNING",
          title: "Social City Runs",
          subtitle: "Easy-paced riverside 5K runs followed by coffee & effortless new friendships.",
          image: "/running-event.jpg",
        },
      ]
    : [
        {
          tag: "01 · DINNER CLUB",
          title: "周四盲盒晚宴",
          subtitle: "6 位陌生人围坐一桌，开餐前 24 小时解锁神秘餐厅。",
          image: "/dinner-event.jpg",
        },
        {
          tag: "02 · ENGLISH CORNER",
          title: "同城英语角",
          subtitle: "全英/双语松弛聊，话题卡自然破冰，认识爱表达的同频伙伴。",
          image: "/drinks-event.jpg",
        },
        {
          tag: "03 · OUTDOOR CAMPING",
          title: "周末轻奢露营",
          subtitle: "逃离写字楼走进山野草坪，天幕咖啡与篝火，新手拎包就能来。",
          image: "/art-event.jpg",
        },
        {
          tag: "04 · CITY RUNNING",
          title: "城市轻跑社交局",
          subtitle: "江边与公园轻松配速 5K，用多巴胺和跑后咖啡认识新朋友。",
          image: "/running-event.jpg",
        },
      ];

  const ritualSteps = isEn
    ? [
        {
          step: "01",
          label: "30 SECONDS",
          title: "Quick Sign-Up & Vibe Check",
          desc: "Join in 10 seconds with phone SMS or email, then finish a 3-step profile. No long bios, no endless swiping.",
        },
        {
          step: "02",
          label: "PICK YOUR SCENE",
          title: "Dinner, English Corner or Outdoors",
          desc: "Choose a Thursday 6-seat blind dinner, an English Corner café table, or a weekend camping & city run.",
        },
        {
          step: "03",
          label: "JUST SHOW UP",
          title: "Venue Unlocks · Enjoy Real Connection",
          desc: "Blind dinner restaurants reveal 24h before with AMap navigation & check-in code. Bring good energy — we handle the rest.",
        },
      ]
    : [
        {
          step: "01",
          label: "30 SECONDS",
          title: "手机号快捷加入",
          desc: "11 位手机号短信验证码秒速登录，完成 3 步轻量问卷。无需个人简介，无需滑动匹配。",
        },
        {
          step: "02",
          label: "WEDNESDAY NIGHT",
          title: "匹配同桌 · 多元场景",
          desc: "参与每周四 6 人盲盒晚餐，或挑选同城英语角、周末露营与城市跑步局，提前看清预算与氛围。",
        },
        {
          step: "03",
          label: "THURSDAY 20:00",
          title: "揭晓地点 · 出现就好",
          desc: "盲盒晚餐开餐前 24 小时解锁神秘餐厅与高德精准导航，3 小时前送达接头暗号。下班直接赴约就好。",
        },
      ];

  const trustItems = isEn
    ? [
        {
          icon: Smartphone,
          title: "10-Second Sign-Up",
          desc: "Instant China SMS code or email magic link — zero friction.",
        },
        {
          icon: Lock,
          title: "24h Venue Privacy",
          desc: "Blind dinner restaurants stay private until 24h before start for confirmed guests.",
        },
        {
          icon: ShieldCheck,
          title: "Transparent 3-Part Pricing",
          desc: "Service fee (waivable with coupon) + refundable deposit. Dinner is split AA on-site.",
        },
        {
          icon: CheckCircle2,
          title: "Solo & Women Friendly",
          desc: "Public vetted venues, drinks always optional, mutual ratings & one-tap report.",
        },
      ]
    : [
        {
          icon: Smartphone,
          title: "手机号一键直达",
          desc: "全新阿里云短信验证码注册登录，告别翻找邮箱链接。",
        },
        {
          icon: Lock,
          title: "24 小时地址保密",
          desc: "盲盒晚餐具体餐厅仅在开餐前 24 小时向已确认席位者揭晓。",
        },
        {
          icon: ShieldCheck,
          title: "押金防鸽 · 赴约全退",
          desc: "报名费与押金均不含餐费（餐费现场 AA）；按时赴约后 24–48 小时内退还押金。",
        },
        {
          icon: CheckCircle2,
          title: "女生友好 · 边界守护",
          desc: "公开精选餐厅、饮酒自由绝不劝酒，支持餐后双向匿名互评与一键拉黑举报。",
        },
      ];

  const metrics = isEn
    ? [
        { value: `${stats.coveredCitiesCount} Cities`, label: "Growing Urban Network" },
        { value: "6 Seats", label: "Golden Table Ratio" },
        { value: "4 Formats", label: "Dinner · English · Camp · Run" },
        { value: `${stats.interestTagsCount}+`, label: "Shared Interest Tags" },
      ]
    : [
        { value: `${stats.coveredCitiesCount} 城`, label: "核心城市网络覆盖" },
        { value: "6 人 / 桌", label: "黄金比例深度对话" },
        { value: "多元场景", label: "盲盒晚餐 · 英语角 · 露营跑步" },
        { value: `${stats.interestTagsCount}+`, label: "同频兴趣标签匹配" },
      ];

  return (
    <div className="min-h-screen bg-[#fbf7f4] pb-[calc(5.25rem+env(safe-area-inset-bottom,0px))] text-[#1f1715] md:pb-0">
      {/* Sticky Minimalist Header */}
      <header className="safe-area-top sticky top-0 z-40 border-b border-[#ece0d9]/90 bg-[#fbf7f4]/86 backdrop-blur-2xl">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-2 px-4 sm:px-6 md:h-16 lg:px-8">
          <Link href="/" className="group flex items-center gap-2">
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
            <a href="#ritual" className="transition hover:text-[#1f1715]">
              {isEn ? "How It Works" : "周四仪式"}
            </a>
            <Link href="/events" className="transition hover:text-[#1f1715]">
              {isEn ? "Events" : "近期活动"}
            </Link>
            <a href="#atmosphere" className="transition hover:text-[#1f1715]">
              {isEn ? "Experiences" : "多元场景"}
            </a>
            <Link href="/pricing" className="transition hover:text-[#1f1715]">
              {isEn ? "Pricing" : "收费说明"}
            </Link>
            <a href="#concierge" className="transition hover:text-[#ff2442]">
              {isEn ? `${persona.name} AI` : `${persona.shortTab} AI`}
            </a>
          </nav>

          <div className="flex items-center gap-1.5 sm:gap-2">
            <LanguageSwitcher compact />
            {isLoggedIn ? (
              <>
                <Link
                  href="/events"
                  className="hidden rounded-full px-3.5 py-2 text-sm font-medium text-[#5c4842] transition hover:bg-[#f2e7e1] lg:inline-flex"
                >
                  {isEn ? "Browse" : "浏览活动"}
                </Link>
                <Link
                  href="/dashboard"
                  className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#1f1715] px-3.5 text-xs font-medium text-white transition active:scale-95 hover:bg-[#332622] md:h-10 md:px-5 md:text-sm"
                >
                  {isEn ? "Dashboard" : "进入主页"}
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </>
            ) : (
              <>
                <Link
                  href="/login"
                  className="rounded-full px-2.5 py-1.5 text-xs font-medium text-[#6f5a53] transition hover:bg-[#f2e7e1] hover:text-[#1f1715] md:px-3.5 md:py-2 md:text-sm"
                >
                  {isEn ? "Log in" : "登录"}
                </Link>
                <Link
                  href="/register"
                  className="inline-flex h-9 items-center gap-1 rounded-full bg-[#ff2442] px-3.5 text-xs font-medium text-white shadow-[0_8px_22px_rgba(255,36,66,0.24)] transition active:scale-95 hover:bg-[#e41d39] md:h-10 md:px-5 md:text-sm"
                >
                  {isEn ? "Join" : "手机号加入"}
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main>
        {/* ================= MOBILE / IPHONE APP HERO (< md) ================= */}
        <section className="px-4 pt-4 pb-6 md:hidden">
          <div className="relative flex min-h-[66dvh] max-h-[600px] flex-col justify-between overflow-hidden rounded-[28px] border border-[#e6d6cd] bg-[#18110f] shadow-[0_24px_64px_rgba(24,17,15,0.22)]">
            <Image
              src={heroSrc}
              alt={isEn ? "Fanfou Thursday blind dinner table" : "饭否周四盲盒晚餐餐桌氛围"}
              fill
              preload
              sizes="100vw"
              className="object-cover"
            />
            <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(18,11,9,0.34)_0%,rgba(18,11,9,0.18)_38%,rgba(18,11,9,0.88)_100%)]" />

            <div className="relative z-10 flex items-center justify-between p-4">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-black/35 px-3 py-1.5 text-[11px] font-medium tracking-wider text-white backdrop-blur-md">
                <span className="h-1.5 w-1.5 rounded-full bg-[#ff2442]" />
                {isEn ? "Thursday · 6-Seat Club" : "周四晚 · 6 人盲盒晚餐"}
              </span>
              <span className="rounded-full bg-[#ff2442] px-2.5 py-1 text-[11px] font-semibold text-white shadow-sm">
                {stats.upcomingEventsCount > 0
                  ? isEn
                    ? `${stats.upcomingEventsCount} Open`
                    : `${stats.upcomingEventsCount} 场开放中`
                  : isEn
                    ? "Open"
                    : "开放预约"}
              </span>
            </div>

            <div className="relative z-10 p-5 text-white">
              <p className="text-[11px] font-medium uppercase tracking-[0.22em] text-[#e7cfc5]">
                Dinner · English Corner · Outdoors
              </p>
              <h1 className="font-editorial mt-2 text-[30px] font-semibold leading-[1.18] tracking-tight text-white">
                {isEn ? (
                  <>
                    Turn strangers into friends,
                    <span className="block text-[#ff8b72]">
                      around one warm table.
                    </span>
                  </>
                ) : (
                  <>
                    把城市里有趣的人，
                    <span className="block text-[#ff8b72]">
                      放在同一张温暖餐桌旁。
                    </span>
                  </>
                )}
              </h1>
              <p className="mt-3 text-[13px] leading-6 text-white/82">
                {isEn
                  ? "No bios or swiping. Join curated Thursday blind dinners, English Corners, and weekend camping & city runs."
                  : "无需简介与左滑，开餐前 24 小时解锁神秘餐厅。下班后赴一场 6 人好饭，或加入英语角与户外局。"}
              </p>

              {featuredEvent && (
                <Link
                  href={`/events/${featuredEvent.id}`}
                  className="mt-4 flex items-center justify-between rounded-2xl border border-white/18 bg-white/12 px-3.5 py-2.5 text-xs text-white backdrop-blur-xl active:scale-[0.98] transition-transform"
                >
                  <div className="min-w-0 pr-2">
                    <p className="truncate font-semibold text-white">
                      {isEn
                        ? featuredEvent.titleEn || featuredEvent.title
                        : featuredEvent.title}
                    </p>
                    <p className="mt-0.5 text-[11px] text-white/75">
                      {formatEventDateLabel(featuredEvent.date, locale)} ·{" "}
                      {isEn
                        ? `${featuredEvent.seatsRemaining} seats left`
                        : `余 ${featuredEvent.seatsRemaining} 席`}
                    </p>
                  </div>
                  <span className="shrink-0 rounded-full bg-white px-2.5 py-1 text-[11px] font-semibold text-[#18110f]">
                    {isEn ? "View" : "查看"}
                  </span>
                </Link>
              )}

              <div className="mt-4 grid grid-cols-2 gap-2.5">
                <Link
                  href={isLoggedIn ? "/events" : "/register"}
                  className="flex h-12 items-center justify-center gap-1.5 rounded-full bg-[#ff2442] text-sm font-semibold text-white shadow-[0_12px_28px_rgba(255,36,66,0.34)] transition active:scale-95"
                >
                  {isLoggedIn
                    ? isEn
                      ? "Book a Seat"
                      : "立即预订席位"
                    : isEn
                      ? "Join Free"
                      : "手机号加入"}
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  href="/events"
                  className="flex h-12 items-center justify-center rounded-full border border-white/25 bg-white/12 text-sm font-medium text-white backdrop-blur-md transition active:scale-95"
                >
                  {isEn ? "Explore Events" : "查看近期活动"}
                </Link>
              </div>
            </div>
          </div>

          <IosInstallBanner />

          <div className="mt-1">
            <HeroQuickAsk />
          </div>
        </section>

        {/* ================= DESKTOP WEB HERO (md:+) ================= */}
        <section className="relative hidden overflow-hidden md:block">
          <div className="pointer-events-none absolute inset-x-0 top-0 h-[520px] bg-[radial-gradient(ellipse_at_15%_0%,rgba(255,36,66,0.08),transparent_55%),radial-gradient(ellipse_at_85%_10%,rgba(218,162,126,0.14),transparent_50%)]" />

          <div className="relative mx-auto grid max-w-7xl items-center gap-12 px-6 pb-20 pt-14 lg:grid-cols-[1.02fr_0.98fr] lg:gap-16 lg:px-8 lg:pb-24 lg:pt-16">
            <div className="max-w-xl">
              <div className="inline-flex items-center gap-2 rounded-full border border-[#eddcd4] bg-white/90 px-3.5 py-1.5 text-xs font-medium tracking-wide text-[#5d4741] shadow-[0_4px_16px_rgba(45,28,22,0.04)]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#ff2442]" />
                {isEn
                  ? "DINNER CLUB · ENGLISH CORNER · CAMPING & RUNS"
                  : "THURSDAY DINNER CLUB · 盲盒晚餐 · 英语角 · 户外局"}
              </div>

              <h1 className="font-editorial mt-7 text-5xl font-semibold leading-[1.15] tracking-tight text-[#1f1715] lg:text-[56px]">
                {isEn ? (
                  <>
                    Put the city&apos;s warmest people
                    <span className="mt-1 block text-[#ff2442]">
                      around one unforgettable table.
                    </span>
                  </>
                ) : (
                  <>
                    把城市里有趣的人，
                    <span className="mt-1 block text-[#ff2442]">
                      放在同一张温暖餐桌旁。
                    </span>
                  </>
                )}
              </h1>

              <p className="mt-6 text-lg leading-8 text-[#6e5952]">
                {isEn
                  ? "No lengthy bios. No endless swiping. Join 6-seat Thursday blind dinners, bilingual English Corners, and weekend camping & city runs — just show up and let real friendships unfold."
                  : "无需写长篇个人简介，无需无止境地左滑右滑。每周四晚 6 人盲盒晚餐，延伸至同城英语角与周末露营跑步——你只需要准时出现，让陌生人自然成为朋友。"}
              </p>

              <div className="mt-9 flex flex-wrap items-center gap-3.5">
                <Link
                  href={isLoggedIn ? "/events" : "/register"}
                  className="inline-flex h-12 items-center gap-2 rounded-full bg-[#1f1715] px-7 text-sm font-medium text-white shadow-[0_14px_32px_rgba(31,23,21,0.2)] transition hover:-translate-y-0.5 hover:bg-[#332622]"
                >
                  {isLoggedIn
                    ? isEn
                      ? "Reserve Your Spot"
                      : "预订本周席位"
                    : isEn
                      ? "Join in 10 Seconds"
                      : "手机号 10 秒快捷加入"}
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  href="/events"
                  className="inline-flex h-12 items-center gap-2 rounded-full border border-[#dfd0c8] bg-white/90 px-6 text-sm font-medium text-[#2d211e] transition hover:border-[#c9b4aa] hover:bg-white"
                >
                  {isEn ? "Browse Open Events" : "查看近期活动"}
                </Link>
              </div>

              <HeroQuickAsk />
            </div>

            <div className="relative">
              <div className="relative aspect-[5/6] w-full overflow-hidden rounded-[24px] border border-[#e6d6cd] bg-[#18110f] shadow-[0_32px_90px_rgba(38,22,18,0.18)]">
                <Image
                  src={heroSrc}
                  alt={isEn ? "Fanfou Thursday blind dinner atmosphere" : "饭否周四盲盒晚餐餐桌氛围"}
                  fill
                  preload
                  sizes="(max-width: 1024px) 100vw, 48vw"
                  className="object-cover"
                />
                <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(20,12,10,0.06)_0%,rgba(20,12,10,0.12)_52%,rgba(18,11,9,0.78)_100%)]" />

                <div className="absolute left-5 top-5 inline-flex items-center gap-2 rounded-full border border-white/20 bg-black/30 px-3.5 py-1.5 text-[11px] font-medium tracking-widest text-white/90 backdrop-blur-md">
                  <Utensils className="h-3.5 w-3.5 text-[#ff7a59]" />
                  6 SEATS · 1 TABLE
                </div>

                <div className="absolute bottom-5 left-5 right-5 rounded-2xl border border-white/18 bg-[#18110f]/68 p-5 text-white backdrop-blur-xl">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <p className="text-[11px] font-medium uppercase tracking-[0.2em] text-[#e7cfc5]">
                        Next Featured Meetup
                      </p>
                      <p className="font-editorial mt-1 text-xl font-medium text-white">
                        {featuredEvent
                          ? isEn
                            ? featuredEvent.titleEn || featuredEvent.title
                            : featuredEvent.title
                          : isEn
                            ? "Thursday 20:00 · Blind Dinner Club"
                            : "周四晚 20:00 · 城市盲盒晚餐"}
                      </p>
                      <p className="mt-1.5 text-xs text-white/75">
                        {featuredEvent
                          ? isEn
                            ? `${formatEventDateLabel(featuredEvent.date, locale)} · ${featuredEvent.seatsRemaining}/${featuredEvent.maxAttendees} left · Venue reveals 24h prior`
                            : `${featuredEvent.dateLabel} · 余 ${featuredEvent.seatsRemaining}/${featuredEvent.maxAttendees} 席 · 开餐前 24h 揭晓餐厅`
                          : isEn
                            ? "Curated local matches · Mystery restaurant reveals 24h prior"
                            : "周三揭晓同桌画像 · 开餐前 24 小时解锁神秘餐厅地址"}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-full bg-[#ff2442] px-3 py-1 text-xs font-medium text-white">
                      {stats.upcomingEventsCount > 0
                        ? isEn
                          ? `${stats.upcomingEventsCount} Open`
                          : `${stats.upcomingEventsCount} 场开放中`
                        : isEn
                          ? "Open"
                          : "开放预约"}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Subtle Editorial Metrics Strip */}
        <section className="border-y border-[#ece0d9] bg-white/75">
          <div className="mx-auto grid max-w-7xl grid-cols-2 divide-x divide-y divide-[#efe4dd] px-2 sm:px-6 md:grid-cols-4 md:divide-y-0 lg:px-8">
            {metrics.map((item) => (
              <div key={item.label} className="px-4 py-5 text-center md:px-6 md:py-7">
                <p className="font-editorial text-xl font-semibold text-[#1f1715] md:text-3xl">
                  {item.value}
                </p>
                <p className="mt-1 text-[11px] tracking-wide text-[#8c746c] md:mt-1.5 md:text-xs">
                  {item.label}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* 3-Step Ritual */}
        <section id="ritual" className="mx-auto max-w-7xl px-4 py-14 sm:px-6 md:py-24 lg:px-8">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#ff2442]">
              The Ritual
            </p>
            <h2 className="font-editorial mt-2.5 text-2xl font-semibold tracking-tight text-[#1f1715] sm:text-4xl">
              {isEn
                ? "Effortless socializing — just show up and enjoy."
                : "把社交降到最轻，把相遇交给一顿饭。"}
            </h2>
          </div>

          <div className="no-scrollbar -mx-4 mt-8 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-2 md:mx-0 md:mt-12 md:grid md:grid-cols-3 md:gap-6 md:overflow-visible md:px-0 md:pb-0">
            {ritualSteps.map((item) => (
              <div
                key={item.step}
                className="group relative w-[82vw] max-w-[330px] shrink-0 snap-center rounded-2xl border border-[#ece0d9] bg-white p-6 transition duration-300 md:w-auto md:max-w-none md:p-7 md:hover:-translate-y-1 md:hover:border-[#dfc8be] md:hover:shadow-[0_20px_48px_rgba(38,24,20,0.07)]"
              >
                <div className="flex items-center justify-between">
                  <span className="font-editorial text-3xl font-semibold text-[#ff2442]">
                    {item.step}
                  </span>
                  <span className="text-[11px] font-medium tracking-[0.18em] text-[#a38b83]">
                    {item.label}
                  </span>
                </div>
                <div className="my-4 h-px w-10 bg-[#eadbd4] transition-all duration-300 group-hover:w-16 group-hover:bg-[#ff2442] md:my-5" />
                <h3 className="text-lg font-semibold text-[#1f1715]">
                  {item.title}
                </h3>
                <p className="mt-2 text-sm leading-7 text-[#755f58]">
                  {item.desc}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Live Upcoming Events */}
        <section id="tables" className="border-y border-[#ece0d9] bg-white/80 py-14 md:py-24">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div className="max-w-2xl">
                <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#ff2442]">
                  Live Events
                </p>
                <h2 className="font-editorial mt-2.5 text-2xl font-semibold tracking-tight text-[#1f1715] sm:text-4xl">
                  {upcomingEvents.length > 0
                    ? isEn
                      ? "Open seats this week — pick a gathering you love."
                      : "本周开放席位，选一桌喜欢的去赴约。"
                    : isEn
                      ? "Recent gatherings — next table is being curated."
                      : "近期真实餐桌现场，下一桌正在筹备中。"}
                </h2>
              </div>
              <Link
                href="/events"
                className="inline-flex items-center gap-1.5 text-sm font-medium text-[#ff2442] transition hover:text-[#d91636]"
              >
                {isEn ? "Explore All Events" : "前往活动大厅"}
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>

            {upcomingEvents.length > 0 ? (
              <div className="no-scrollbar -mx-4 mt-8 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-2 md:mx-0 md:mt-10 md:grid md:grid-cols-2 md:gap-6 md:overflow-visible md:px-0 md:pb-0 lg:grid-cols-3">
                {upcomingEvents.slice(0, 6).map((ev) => {
                  const verticalBadges = getActivityQuickBadges(
                    ev.type,
                    ev.activityMeta,
                    locale
                  );
                  return (
                    <article
                      key={ev.id}
                      className="group flex w-[86vw] max-w-[360px] shrink-0 snap-center flex-col overflow-hidden rounded-[22px] border border-[#ece0d9] bg-[#fbf7f4] transition duration-300 md:w-auto md:max-w-none md:hover:-translate-y-1 md:hover:shadow-[0_22px_50px_rgba(38,24,20,0.09)]"
                    >
                      <div className="relative h-52 w-full overflow-hidden bg-[#18110f]">
                        <Image
                          src={ev.imageUrl || "/dinner-event.jpg"}
                          alt={isEn ? ev.titleEn || ev.title : ev.title}
                          fill
                          sizes="(max-width: 768px) 86vw, 33vw"
                          className="object-cover transition duration-500 group-hover:scale-105"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-transparent to-black/15" />
                        <div className="absolute left-4 top-4 flex items-center gap-2">
                          <span className="rounded-full bg-white/92 px-3 py-1 text-xs font-semibold text-[#1f1715]">
                            {localizeCity(ev.city, locale)}
                          </span>
                          <span className="rounded-full bg-black/50 px-2.5 py-1 text-xs text-white backdrop-blur-md">
                            {localizeEventType(ev.type, locale)}
                          </span>
                        </div>
                        <div className="absolute bottom-3.5 left-4 right-4 flex items-center justify-between text-xs text-white/92">
                          <span className="inline-flex items-center gap-1.5">
                            <CalendarDays className="h-3.5 w-3.5" />
                            {formatEventDateLabel(ev.date, locale)}
                          </span>
                          <span className="font-semibold">
                            {ev.priceAmount > 0
                              ? isEn
                                ? `¥${ev.priceAmount} Deposit · AA`
                                : `押金 ¥${ev.priceAmount} · 餐费AA`
                              : isEn
                                ? "No Deposit · AA"
                                : "免押金 · 餐费AA"}
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-1 flex-col p-5 md:p-6">
                        <h3 className="font-editorial text-xl font-semibold text-[#1f1715]">
                          {isEn ? ev.titleEn || ev.title : ev.title}
                        </h3>
                        {(isEn ? ev.descriptionEn || ev.description : ev.description) && (
                          <p className="mt-2 line-clamp-2 text-sm leading-6 text-[#755f58]">
                            {isEn ? ev.descriptionEn || ev.description : ev.description}
                          </p>
                        )}
                        <div className="mt-4 flex flex-wrap gap-1.5">
                          {verticalBadges.map((b) => (
                            <span
                              key={b}
                              className="rounded-full bg-white px-2.5 py-1 text-xs text-[#5d4741] ring-1 ring-[#eadbd4]"
                            >
                              {b}
                            </span>
                          ))}
                          {ev.estimatedCuisine && (
                            <span className="rounded-full bg-white px-2.5 py-1 text-xs text-[#5d4741] ring-1 ring-[#eadbd4]">
                              {localizeDiningTag(ev.estimatedCuisine, locale)}
                            </span>
                          )}
                          {ev.estimatedSpend && (
                            <span className="rounded-full bg-white px-2.5 py-1 text-xs text-[#5d4741] ring-1 ring-[#eadbd4]">
                              {localizeDiningTag(ev.estimatedSpend, locale)}
                            </span>
                          )}
                          {ev.estimatedSpicy && (
                            <span className="rounded-full bg-white px-2.5 py-1 text-xs text-[#5d4741] ring-1 ring-[#eadbd4]">
                              {localizeDiningTag(ev.estimatedSpicy, locale)}
                            </span>
                          )}
                        </div>
                        <div className="mt-auto flex items-center justify-between border-t border-[#ece0d9] pt-4 text-xs">
                          <span className="inline-flex items-center gap-1.5 text-[#6e5952]">
                            <Users className="h-3.5 w-3.5 text-[#ff2442]" />
                            {isEn
                              ? `${ev.confirmedCount}/${ev.maxAttendees} confirmed (${ev.seatsRemaining} left)`
                              : `已确认 ${ev.confirmedCount}/${ev.maxAttendees}（余 ${ev.seatsRemaining} 席）`}
                          </span>
                          <Link
                            href={`/events/${ev.id}`}
                            className="rounded-full bg-[#18110f] px-3.5 py-1.5 font-semibold text-white transition active:scale-95 hover:bg-[#ff2442]"
                          >
                            {isEn ? "Details →" : "查看详情 →"}
                          </Link>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            ) : (
              <>
                <div className="mt-8 rounded-2xl border border-[#ebd7cf] bg-[linear-gradient(135deg,#fff5f2_0%,#ffffff_100%)] p-6 sm:p-8 md:mt-10">
                  <div className="flex flex-col items-start justify-between gap-6 md:flex-row md:items-center">
                    <div>
                      <div className="inline-flex items-center gap-2 rounded-full bg-[#ff2442]/10 px-3 py-1 text-xs font-semibold text-[#ff2442]">
                        <Clock className="h-3.5 w-3.5" />
                        {isEn ? "Next Thursday Table Curating" : "新一期周四盲盒晚餐筹备中"}
                      </div>
                      <h3 className="font-editorial mt-3 text-2xl font-semibold text-[#1f1715]">
                        {isEn
                          ? "Join now and get notified as soon as seats drop."
                          : "先用手机号加入，新局开放第一时间通知你。"}
                      </h3>
                      <p className="mt-2 max-w-xl text-sm leading-6 text-[#755f58]">
                        {isEn
                          ? "Complete a 30-second profile to receive your welcome service-fee coupon and priority local invites."
                          : "完成 3 步轻量问卷即可领取新人服务费抵扣券，优先收到同城餐桌、英语角与户外活动通知。"}
                      </p>
                    </div>
                    <Link
                      href={isLoggedIn ? "/events" : "/register"}
                      className="inline-flex h-11 shrink-0 items-center gap-2 rounded-full bg-[#ff2442] px-6 text-sm font-medium text-white shadow-[0_10px_24px_rgba(255,36,66,0.22)] transition hover:bg-[#e11c38]"
                    >
                      {isLoggedIn
                        ? isEn
                          ? "Go to Events"
                          : "进入活动大厅"
                        : isEn
                          ? "Join Free"
                          : "手机号抢先预约"}
                      <ArrowRight className="h-4 w-4" />
                    </Link>
                  </div>
                </div>

                {recentCompletedEvents.length > 0 && (
                  <div className="no-scrollbar -mx-4 mt-8 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-2 md:mx-0 md:grid md:grid-cols-3 md:gap-6 md:overflow-visible md:px-0 md:pb-0">
                    {recentCompletedEvents.slice(0, 3).map((ev) => (
                      <article
                        key={ev.id}
                        className="w-[82vw] max-w-[330px] shrink-0 snap-center overflow-hidden rounded-2xl border border-[#ece0d9] bg-[#fbf7f4] md:w-auto md:max-w-none"
                      >
                        <div className="relative h-44 w-full bg-[#18110f]">
                          <Image
                            src={ev.imageUrl || "/dinner-event.jpg"}
                            alt={isEn ? ev.titleEn || ev.title : ev.title}
                            fill
                            sizes="(max-width: 768px) 82vw, 33vw"
                            className="object-cover"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent" />
                          <span className="absolute left-3.5 top-3.5 rounded-full bg-white/90 px-2.5 py-1 text-xs font-semibold text-[#1f1715]">
                            {localizeCity(ev.city, locale)} · {isEn ? "Past" : "往期回顾"}
                          </span>
                          <span className="absolute bottom-3 left-3.5 text-xs text-white/90">
                            {isEn ? `${ev.attendanceCount} attended` : `${ev.attendanceCount} 人赴约`}
                          </span>
                        </div>
                        <div className="p-5">
                          <h4 className="font-editorial line-clamp-1 text-lg font-semibold text-[#1f1715]">
                            {isEn ? ev.titleEn || ev.title : ev.title}
                          </h4>
                          <p className="mt-1.5 line-clamp-2 text-xs leading-6 text-[#7c665f]">
                            {isEn
                              ? ev.descriptionEn ||
                                ev.description ||
                                "6 local guests shared dinner and effortless conversations."
                              : ev.description || "6 位同城伙伴围坐一桌，在轻松氛围里认识了新朋友。"}
                          </p>
                          <div className="mt-3 flex items-center justify-between text-[11px] text-[#9a837b]">
                            <span>{ev.dateLabel}</span>
                            <span>
                              {ev.estimatedCuisine
                                ? localizeDiningTag(ev.estimatedCuisine, locale)
                                : localizeEventType(ev.type, locale)}
                            </span>
                          </div>
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
        </section>

        {/* Dark Espresso Editorial Atmosphere Band */}
        <section id="atmosphere" className="bg-[#18110f] py-16 text-white md:py-24">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
              <div className="max-w-2xl">
                <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#ff7a59]">
                  Experiences &amp; Verticals
                </p>
                <h2 className="font-editorial mt-2.5 text-2xl font-semibold tracking-tight text-white sm:text-4xl">
                  {isEn
                    ? "From Thursday dinners to English Corners, camping & city runs."
                    : "从一顿周四晚餐开始，延伸出英语角与户外露营跑步。"}
                </h2>
              </div>
              <p className="max-w-sm text-sm leading-7 text-[#bfa9a0]">
                {isEn
                  ? "Every format is designed for low-pressure, authentic connection — whether over local cuisine, bilingual conversation, or weekend trails."
                  : "我们筛选真正有氛围的小馆、双语咖啡馆与户外营地，让每一次线下见面都值得专程前往。"}
              </p>
            </div>

            <div className="no-scrollbar -mx-4 mt-8 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-2 md:mx-0 md:mt-12 md:grid md:grid-cols-2 md:gap-5 md:overflow-visible md:px-0 md:pb-0 lg:grid-cols-4">
              {atmosphereCards.map((card) => (
                <div
                  key={card.tag}
                  className="group relative aspect-[3/4] w-[74vw] max-w-[290px] shrink-0 snap-center overflow-hidden rounded-[22px] border border-white/10 bg-[#241a17] md:w-auto md:max-w-none"
                >
                  <Image
                    src={card.image}
                    alt={card.title}
                    fill
                    sizes="(max-width: 768px) 74vw, (max-width: 1024px) 50vw, 25vw"
                    className="object-cover transition duration-700 group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(18,12,10,0.08)_0%,rgba(18,12,10,0.22)_45%,rgba(16,10,8,0.88)_100%)]" />
                  <div className="absolute inset-x-5 bottom-5">
                    <p className="text-[10px] font-semibold tracking-[0.2em] text-[#ff8b72]">
                      {card.tag}
                    </p>
                    <h3 className="font-editorial mt-1.5 text-xl font-semibold text-white">
                      {card.title}
                    </h3>
                    <p className="mt-2 text-xs leading-5 text-white/78">
                      {card.subtitle}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Cities, Safety & Embedded DeepSeek V4.1 Flash AI Host */}
        <section id="concierge" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 md:py-24 lg:px-8">
          <div className="grid items-start gap-10 lg:grid-cols-[0.95fr_1.05fr] lg:gap-16">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#ff2442]">
                Cities &amp; Table Host AI · {persona.name}
              </p>
              <h2 className="font-editorial mt-2.5 text-2xl font-semibold tracking-tight text-[#1f1715] sm:text-4xl">
                {isEn
                  ? `Questions about Fanfou? Ask ${persona.name}, our AI Host.`
                  : `有任何关于饭否的疑问，直接问餐桌主理 AI「${persona.name}」。`}
              </h2>
              <p className="mt-3 text-sm leading-7 text-[#755f58]">
                {isEn
                  ? `${persona.name} is powered by DeepSeek V4.1 Flash with live site data — ask in English or Chinese about events, transparent 3-part pricing, deposits, or solo safety.`
                  : `${persona.name}接入 DeepSeek V4.1 Flash，实时同步站内餐桌排期、报名步骤、费用押金与 AA 规则、英语角与户外活动及女生独自赴约安全保障。`}
              </p>

              {/* Cities */}
              <div className="mt-7">
                <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#8d746d]">
                  <MapPin className="h-3.5 w-3.5 text-[#ff2442]" />
                  {isEn
                    ? "Cities (Highlighted = Most Active)"
                    : "覆盖城市（点亮为高活跃城市）"}
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {CITIES.map((city) => {
                    const isHot = activeCitySet.has(city);
                    return (
                      <span
                        key={city}
                        className={
                          isHot
                            ? "inline-flex items-center gap-1.5 rounded-full border border-[#ff2442]/30 bg-[#fff1ef] px-3.5 py-1.5 text-xs font-semibold text-[#d91636]"
                            : "inline-flex items-center rounded-full border border-[#e7d8d0] bg-white px-3.5 py-1.5 text-xs text-[#6f5a53]"
                        }
                      >
                        {isHot && (
                          <span className="h-1.5 w-1.5 rounded-full bg-[#ff2442]" />
                        )}
                        {localizeCity(city, locale)}
                      </span>
                    );
                  })}
                </div>
              </div>

              {/* Trust & Safety Grid */}
              <div className="mt-7 grid grid-cols-2 gap-3 sm:gap-4">
                {trustItems.map((item) => {
                  const Icon = item.icon;
                  return (
                    <div
                      key={item.title}
                      className="rounded-xl border border-[#ece0d9] bg-white p-3.5 sm:p-4"
                    >
                      <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#fff0ef] text-[#ff2442]">
                        <Icon className="h-4 w-4" />
                      </div>
                      <h3 className="mt-2.5 text-xs font-semibold text-[#1f1715] sm:text-sm">
                        {item.title}
                      </h3>
                      <p className="mt-1 text-[11px] leading-5 text-[#7c665f] sm:text-xs">
                        {item.desc}
                      </p>
                    </div>
                  );
                })}
              </div>

              {interests.length > 0 && (
                <div className="mt-6">
                  <p className="flex items-center gap-1.5 text-xs font-medium text-[#8d746d]">
                    <Sparkles className="h-3.5 w-3.5 text-[#ff2442]" />
                    {isEn ? "Popular Community Interests" : "社区热门同频标签"}
                  </p>
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {interests.slice(0, 12).map((tag) => (
                      <span
                        key={tag}
                        className="rounded-full bg-[#f4eae4] px-2.5 py-1 text-[11px] text-[#6a544d]"
                      >
                        #{tag}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div>
              <AiConcierge mode="inline" />
            </div>
          </div>
        </section>

        {/* Closing Editorial CTA */}
        <section className="border-t border-[#ece0d9] bg-white py-16 md:py-20">
          <div className="mx-auto max-w-3xl px-4 text-center sm:px-6 lg:px-8">
            <p className="text-xs font-semibold uppercase tracking-[0.24em] text-[#ff2442]">
              Join The Table
            </p>
            <h2 className="font-editorial mt-3 text-2xl font-semibold tracking-tight text-[#1f1715] sm:text-4xl">
              {isEn
                ? "Save a seat for yourself this week."
                : "这周四晚上，留一个座位给自己。"}
            </h2>
            <p className="mx-auto mt-3 max-w-xl text-sm leading-7 text-[#755f58]">
              {isEn
                ? "Sign up in 10 seconds and complete a 3-step vibe check. Leave the venue curation and icebreakers to Fanfou."
                : "10 秒手机号快捷注册，3 步轻量问卷。把找餐厅、挑营地和破冰交给我们，你只需带着好心情赴约。"}
            </p>
            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              <Link
                href={isLoggedIn ? "/events" : "/register"}
                className="inline-flex h-12 items-center gap-2 rounded-full bg-[#ff2442] px-8 text-sm font-medium text-white shadow-[0_14px_30px_rgba(255,36,66,0.24)] transition active:scale-95 hover:-translate-y-0.5 hover:bg-[#e11c38]"
              >
                {isLoggedIn
                  ? isEn
                    ? "Explore Events"
                    : "前往活动大厅"
                  : isEn
                    ? "Join with Phone / Email"
                    : "立即用手机号加入"}
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/pricing"
                className="inline-flex h-12 items-center rounded-full border border-[#dfd0c8] bg-[#fbf7f4] px-6 text-sm font-medium text-[#2d211e] transition hover:bg-[#f3e9e3]"
              >
                {isEn ? "View Transparent Pricing" : "查看收费与押金说明"}
              </Link>
            </div>
          </div>
        </section>
      </main>

      {/* Refined Minimal Footer */}
      <footer className="border-t border-[#ece0d9] bg-[#fbf7f4]">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-4 py-8 text-xs text-[#8d746d] sm:flex-row sm:px-6 lg:px-8">
          <div className="flex flex-col items-center gap-1 sm:items-start">
            <div className="flex items-center gap-2">
              <span className="font-editorial text-base font-semibold text-[#1f1715]">
                {isEn ? "Fanfou" : "饭否"}
              </span>
              <span>
                · {isEn ? "Turn strangers into friends" : "将陌生人变成朋友"} · meal-meet.com
              </span>
            </div>
            <p className="text-[11px] text-[#a38b83]">
              {isEn ? "Contact & Support: admin@meal-meet.com" : "客服与合作联系：admin@meal-meet.com"}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2">
            <Link href="/events" className="transition hover:text-[#1f1715]">
              {isEn ? "Events" : "活动大厅"}
            </Link>
            <Link href="/pricing" className="transition hover:text-[#1f1715]">
              {isEn ? "Pricing" : "收费说明"}
            </Link>
            <Link href="/about" className="transition hover:text-[#1f1715]">
              {isEn ? "About" : "关于我们"}
            </Link>
            <Link href="/terms" className="transition hover:text-[#1f1715]">
              {isEn ? "Terms & Privacy" : "用户协议与隐私"}
            </Link>
            <Link href="/login" className="transition hover:text-[#1f1715]">
              {isEn ? "Log in" : "登录"}
            </Link>
            <Link href="/register" className="transition hover:text-[#1f1715]">
              {isEn ? "Sign up" : "注册"}
            </Link>
          </div>
        </div>
      </footer>

      <MobileHomeTabBar
        isLoggedIn={isLoggedIn}
        upcomingCount={stats.upcomingEventsCount}
      />

      <AiConcierge mode="floating" />
    </div>
  );
}
