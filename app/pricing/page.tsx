import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  CreditCard,
  ShieldCheck,
  Sparkles,
  Utensils,
} from "lucide-react";
import { LanguageSwitcher } from "@/components/i18n/LanguageSwitcher";
import { getServerLocale } from "@/lib/i18n/server";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "收费与押金说明 · Pricing | 饭否 Meal Meet",
  description:
    "Transparent 3-part pricing at Fanfou (Meal Meet): booking service fee (waivable), refundable attendance deposit, and on-site AA split.",
};

export default async function PricingPage() {
  const locale = await getServerLocale();
  const isEn = locale === "en";

  const feeParts = isEn
    ? [
        {
          step: "01",
          badge: "Waived to ¥0 with coupon / invite / Pro",
          title: "Booking Service Fee",
          price: "From ¥15 / event",
          highlight: "Excludes food",
          desc: "Covers venue curation, table/camp booking, group matching, and event hosting (20% of estimated tier: ¥15 for ¥50–100 tier, ¥30 for ¥100–200 tier).",
          notes: [
            "Welcome coupon, friend invite code, or Pro membership waives this fee to ¥0",
            "Exact breakdown is always shown before you pay",
          ],
          icon: Sparkles,
        },
        {
          step: "02",
          badge: "100% Refunded after attending",
          title: "Refundable Attendance Deposit",
          price: "Typically ¥15",
          highlight: "Excludes food · Refundable",
          desc: "Protects every table from last-minute no-shows so every 6-seat dinner, English Corner, or run starts on time.",
          notes: [
            "After attendance is verified, 100% is transferred back to your WeChat/Alipay account within 24–48 hours",
            "Forfeited only for unexcused no-shows; fully refunded if an event is cancelled due to low turnout",
          ],
          icon: ShieldCheck,
        },
        {
          step: "03",
          badge: "Paid directly at the venue",
          title: "On-Site Bill Split (AA)",
          price: "Per actual venue bill",
          highlight: "Not included above",
          desc: "Neither the service fee nor the deposit covers food or drinks. Guests split the actual restaurant/café bill evenly (AA) on-site.",
          notes: [
            "Every event card lists estimated per-person budget upfront (e.g. ¥50–100 / person)",
            "Drinks are always optional and never pressured",
          ],
          icon: Utensils,
        },
      ]
    : [
        {
          step: "01",
          badge: "有券 / 邀请码 / Pro 可免至 ¥0",
          title: "报名费（平台组织服务费）",
          price: "按档位约 ¥15 起",
          highlight: "不含餐费",
          desc: "用于餐厅精选筛选、场地预订、算法匹配同桌与活动组织运营。按活动预估人均档位的 20% 计算（如 ￥50-100/人 档为 ¥15，￥100-200/人 档为 ¥30）。",
          notes: [
            "新用户注册赠券、填写好友邀请码或 Pro 会员均可直接抵扣为 ¥0",
            "具体金额在报名确认弹窗中清晰展示后再付款",
          ],
          icon: Sparkles,
        },
        {
          step: "02",
          badge: "按时赴约后 100% 全额退还",
          title: "出席押金（防鸽履约保证金）",
          price: "常见 ¥15 / 场",
          highlight: "不含餐费 · 可全退",
          desc: "仅用于防止临时放鸽子，保障每一桌 6 位小伙伴都能准时成行、不冷场。",
          notes: [
            "按时到场赴约后，经管理员核实出席，24–48 小时内全额转账退还至您绑定的微信/支付宝实名账户",
            "临近开餐无故爽约（放鸽子）押金不予退还；若单场人数不足未成桌，押金与服务费全额退还",
          ],
          icon: ShieldCheck,
        },
        {
          step: "03",
          badge: "到店按实际点单结算",
          title: "现场餐费（整桌 AA 分摊）",
          price: "以各活动预估人均为准",
          highlight: "现场向餐厅结算",
          desc: "线上支付的报名费与出席押金均不包含吃饭费用。用餐结束后，整桌小伙伴按餐厅实际消费账单现场 AA 分摊。",
          notes: [
            "每场活动页都会提前标明预估人均消费区间（如 ￥50-100/人、约 ¥80/人）、菜系、辣度与饮酒规则",
            "饮酒完全自由、绝不劝酒，不喝酒可协商不含酒水费用",
          ],
          icon: Utensils,
        },
      ];

  return (
    <div className="min-h-screen bg-[#fbf7f4] text-[#1f1715]">
      <header className="safe-area-top sticky top-0 z-40 border-b border-[#ece0d9]/90 bg-[#fbf7f4]/88 backdrop-blur-2xl">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-2 px-4 sm:px-6 md:h-16 lg:px-8">
          <Link href="/" className="flex items-baseline gap-2">
            <span className="font-editorial text-xl font-semibold text-[#1f1715] md:text-2xl">
              {isEn ? "Fanfou" : "饭否"}
            </span>
            <span className="hidden text-[11px] font-medium uppercase tracking-[0.22em] text-[#9b847c] sm:inline">
              Meal Meet
            </span>
          </Link>
          <nav className="hidden items-center gap-7 text-sm text-[#6f5a53] md:flex">
            <Link href="/" className="transition hover:text-[#1f1715]">
              {isEn ? "Home" : "首页"}
            </Link>
            <Link href="/events" className="transition hover:text-[#1f1715]">
              {isEn ? "Events" : "活动大厅"}
            </Link>
            <Link href="/pricing" className="font-medium text-[#ff2442]">
              {isEn ? "Pricing" : "收费说明"}
            </Link>
            <Link href="/about" className="transition hover:text-[#1f1715]">
              {isEn ? "About" : "关于我们"}
            </Link>
          </nav>
          <div className="flex items-center gap-2">
            <LanguageSwitcher compact />
            <Link
              href="/register"
              className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#ff2442] px-4 text-xs font-medium text-white shadow-sm transition hover:bg-[#e11c38] md:text-sm"
            >
              {isEn ? "Join" : "手机号加入"}
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-12 sm:px-6 md:py-20 lg:px-8">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#ff2442]">
            Transparent Pricing
          </p>
          <h1 className="font-editorial mt-3 text-3xl font-semibold tracking-tight text-[#1f1715] sm:text-5xl">
            {isEn
              ? "Three clear parts. Zero hidden costs."
              : "三笔费用清清楚楚，绝无隐形消费。"}
          </h1>
          <p className="mt-4 text-base leading-7 text-[#755f58]">
            {isEn ? (
              <>
                Most importantly:{" "}
                <strong className="text-[#1f1715]">
                  neither the online booking service fee nor the refundable deposit includes your dinner bill
                </strong>
                . Food and drinks are split AA on-site based on what the table orders.
              </>
            ) : (
              <>
                最重要的一点先说明：
                <strong className="text-[#1f1715]">
                  线上支付的「报名服务费」与「出席押金」均不包含吃饭的餐费
                </strong>
                ，餐费是到店用餐后大家按实际账单现场 AA 分摊。
              </>
            )}
          </p>
        </div>

        <div className="mt-10 grid gap-6 md:grid-cols-3">
          {feeParts.map((item) => {
            const Icon = item.icon;
            return (
              <section
                key={item.step}
                className="flex flex-col rounded-2xl border border-[#ece0d9] bg-white p-6 shadow-[0_12px_36px_rgba(38,24,20,0.05)]"
              >
                <div className="flex items-center justify-between">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#fff0ef] text-[#ff2442]">
                    <Icon className="h-5 w-5" />
                  </div>
                  <span className="rounded-full bg-[#fbf7f4] px-2.5 py-1 text-[11px] font-medium text-[#755f58] ring-1 ring-[#ece0d9]">
                    {item.highlight}
                  </span>
                </div>
                <p className="mt-4 text-[11px] font-semibold text-[#ff2442]">
                  {item.badge}
                </p>
                <h2 className="mt-1 text-lg font-semibold text-[#1f1715]">
                  {item.title}
                </h2>
                <p className="font-editorial mt-2 text-2xl font-semibold text-[#1f1715]">
                  {item.price}
                </p>
                <p className="mt-3 text-sm leading-6 text-[#755f58]">
                  {item.desc}
                </p>
                <ul className="mt-4 space-y-2 border-t border-[#f2e7e1] pt-4 text-xs leading-5 text-[#6f5a53]">
                  {item.notes.map((note) => (
                    <li key={note} className="flex items-start gap-2">
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#ff2442]" />
                      <span>{note}</span>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>

        <section className="mt-10 rounded-3xl border border-[#ead9d1] bg-[#18110f] p-6 text-white sm:p-8">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] text-[#ff8b72]">
            <CreditCard className="h-4 w-4" />
            {isEn ? "Quick Example" : "算账示例 · 一眼看懂"}
          </div>
          <h2 className="font-editorial mt-2.5 text-2xl font-semibold">
            {isEn
              ? "Example: a ¥80/person Thursday Blind Dinner"
              : "以一场「预估人均约 ¥80」的周四盲盒晚餐为例："}
          </h2>
          <div className="mt-6 grid gap-4 sm:grid-cols-3">
            <div className="rounded-2xl border border-white/12 bg-white/6 p-4">
              <p className="text-xs text-[#cbb8b0]">
                {isEn ? "1. Paid Online to Book" : "1. 报名时线上支付"}
              </p>
              <p className="mt-1.5 text-lg font-semibold text-white">
                {isEn ? "¥15 w/ Coupon · ¥30 Regular" : "有券 ¥15 / 无券 ¥30"}
              </p>
              <p className="mt-1 text-xs leading-5 text-white/75">
                {isEn
                  ? "¥15 service fee (waived to ¥0 with coupon) + ¥15 refundable deposit. Include your MMxxxxxx remark code when transferring."
                  : "组织服务费 ¥15（新人券/邀请码可抵为 ¥0）+ 出席押金 ¥15。扫码转账时务必备注专属订单码 MMxxxxxx。"}
              </p>
            </div>
            <div className="rounded-2xl border border-white/12 bg-white/6 p-4">
              <p className="text-xs text-[#cbb8b0]">
                {isEn ? "2. Dinner at Restaurant" : "2. 当晚到店用餐"}
              </p>
              <p className="mt-1.5 text-lg font-semibold text-white">
                {isEn ? "~¥80 / person AA" : "现场 AA 约 ¥80 / 人"}
              </p>
              <p className="mt-1 text-xs leading-5 text-white/75">
                {isEn
                  ? "Split the actual bill evenly with your table. No forced drinks or set menus."
                  : "整桌 6 人按餐厅实际点单金额现场 AA 结算，绝不强制点酒或消费套餐。"}
              </p>
            </div>
            <div className="rounded-2xl border border-white/12 bg-white/6 p-4">
              <p className="text-xs text-[#cbb8b0]">
                {isEn ? "3. After Attending" : "3. 赴约结束后退押金"}
              </p>
              <p className="mt-1.5 text-lg font-semibold text-[#ff8b72]">
                {isEn ? "¥15 Deposit Refunded" : "退还 ¥15 出席押金"}
              </p>
              <p className="mt-1 text-xs leading-5 text-white/75">
                {isEn
                  ? "Transferred back to your WeChat/Alipay within 24–48h after attendance verification."
                  : "核实出席后 24–48 小时内全额转账退回微信/支付宝实名账户。"}
              </p>
            </div>
          </div>
        </section>

        <div className="mt-10 flex flex-wrap items-center justify-center gap-3">
          <Link
            href="/events"
            className="inline-flex h-12 items-center gap-2 rounded-full bg-[#ff2442] px-7 text-sm font-medium text-white shadow-sm transition hover:bg-[#e11c38]"
          >
            {isEn ? "Browse Open Events" : "浏览当前开放活动"}
            <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            href="/terms"
            className="inline-flex h-12 items-center rounded-full border border-[#dfd0c8] bg-white px-6 text-sm font-medium text-[#2d211e] transition hover:bg-[#f6ede8]"
          >
            {isEn ? "Terms & Privacy Policy" : "查看用户协议与隐私政策"}
          </Link>
        </div>
      </main>
    </div>
  );
}
