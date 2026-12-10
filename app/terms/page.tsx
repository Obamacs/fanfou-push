import Link from "next/link";
import { ArrowRight, ShieldCheck } from "lucide-react";
import { LanguageSwitcher } from "@/components/i18n/LanguageSwitcher";
import { getServerLocale } from "@/lib/i18n/server";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "用户协议与隐私保护政策 · Terms & Privacy | 饭否 Meal Meet",
  description:
    "Fanfou (meal-meet.com) User Terms, Community Safety Guidelines, and Privacy Policy.",
};

export default async function TermsPage() {
  const locale = await getServerLocale();
  const isEn = locale === "en";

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
            <Link href="/pricing" className="transition hover:text-[#1f1715]">
              {isEn ? "Pricing" : "收费说明"}
            </Link>
            <Link href="/terms" className="font-medium text-[#ff2442]">
              {isEn ? "Terms" : "协议与隐私"}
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

      <main className="mx-auto max-w-3xl px-4 py-12 sm:px-6 md:py-16">
        <div className="inline-flex items-center gap-2 rounded-full bg-[#fff0ef] px-3 py-1 text-xs font-semibold text-[#ff2442]">
          <ShieldCheck className="h-3.5 w-3.5" />
          Legal &amp; Privacy
        </div>
        <h1 className="font-editorial mt-3 text-3xl font-semibold tracking-tight text-[#1f1715] sm:text-4xl">
          饭否用户服务协议与隐私保护政策
        </h1>
        <p className="mt-2 text-xs text-[#9b847c]">
          更新日期：2026 年 12 月 · 适用平台：饭否（https://meal-meet.com）
        </p>

        <div className="mt-8 space-y-6 rounded-2xl border border-[#ece0d9] bg-white p-6 text-sm leading-7 text-[#5d4741] sm:p-8">
          <section>
            <h2 className="text-lg font-semibold text-[#1f1715]">
              一、服务内容与参与资格
            </h2>
            <p className="mt-2">
              饭否（Meal Meet）为年满 18 周岁的成年人提供同城线下 6 人盲盒晚餐与兴趣社交聚会组织匹配服务。注册并使用本平台即表示您确认已年满 18 周岁，并承诺所填写的联系手机号、昵称及基础偏好信息真实有效。
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-[#1f1715]">
              二、费用透明与履约押金约定
            </h2>
            <ul className="mt-2 list-disc space-y-1.5 pl-5">
              <li>
                <strong>三笔费用独立</strong>：平台组织服务费（可使用新人券/邀请码/Pro 抵扣）、可退出席押金、现场餐费 AA 三者相互独立。线上支付的报名服务费与出席押金均不包含到店用餐费用。
              </li>
              <li>
                <strong>押金退还</strong>：按时到场履约后，活动结束经管理员核实出席记录，将于 24–48 小时内全额转账退还至您预留的微信/支付宝实名账户。
              </li>
              <li>
                <strong>取消与爽约</strong>：如临时无法出席，请尽早通过活动页退出并告知管理员；临近开餐无故爽约（放鸽子）的，出席押金不予退还。因人数不足未成桌或不可抗力导致活动取消的，已收服务费与押金全额退还。
              </li>
            </ul>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-[#1f1715]">
              三、社区行为准则与安全保障
            </h2>
            <ul className="mt-2 list-disc space-y-1.5 pl-5">
              <li>
                尊重每位同桌伙伴的个人边界，<strong>严禁强迫劝酒、言语骚扰、肢体越界、未经允许拍摄传播他人肖像或进行商业推销/传销</strong>。
              </li>
              <li>
                所有聚餐均安排在公开合法营业的餐厅。开餐前 24 小时向已确认报名者揭晓具体餐厅地址，请勿将未公开的场次地址或同桌隐私对外扩散。
              </li>
              <li>
                平台提供餐后匿名互评、拉黑与举报通道。一经核实违反社区安全准则，平台有权立即限制或永久封禁相关账号，并视情节配合有关部门处理。
              </li>
            </ul>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-[#1f1715]">
              四、个人信息收集与隐私保护
            </h2>
            <ul className="mt-2 list-disc space-y-1.5 pl-5">
              <li>
                <strong>最小必要收集</strong>：我们仅收集实现登录验证、同桌匹配、活动联络与押金退还所必需的信息（如手机号、邮箱、城市、年龄段、兴趣偏好及您主动提供的退款账号与实名）。
              </li>
              <li>
                <strong>严格保密不公开</strong>：您的 11 位联系手机号、邮箱与退款实名信息仅限平台通知与财务退款使用，绝不向其他参与者公开展示，亦不会向无关第三方出售。
              </li>
              <li>
                <strong>账号与数据权利</strong>：您可在「个人中心」随时修改资料或退款账户；如需注销账号或删除个人数据，请发邮件至{" "}
                <a
                  href="mailto:admin@meal-meet.com"
                  className="font-medium text-[#ff2442] underline-offset-4 hover:underline"
                >
                  admin@meal-meet.com
                </a>
                ，我们将在核验身份后及时处理。
              </li>
            </ul>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-[#1f1715]">
              五、联系与申诉
            </h2>
            <p className="mt-2">
              如您在报名、核对付款备注码、押金退还或线下活动过程中遇到任何疑问或需要紧急协助，请通过活动站内通道或发送邮件至{" "}
              <a
                href="mailto:admin@meal-meet.com"
                className="font-medium text-[#ff2442] underline-offset-4 hover:underline"
              >
                admin@meal-meet.com
              </a>{" "}
              联系饭否运营团队。
            </p>
          </section>
        </div>
      </main>

      <footer className="border-t border-[#ece0d9] bg-[#fbf7f4]">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-4 py-8 text-xs text-[#8d746d] sm:flex-row sm:px-6 lg:px-8">
          <span>饭否 · 将陌生人变成朋友 · meal-meet.com</span>
          <div className="flex flex-wrap items-center gap-5">
            <Link href="/" className="hover:text-[#1f1715]">首页</Link>
            <Link href="/events" className="hover:text-[#1f1715]">活动大厅</Link>
            <Link href="/pricing" className="hover:text-[#1f1715]">收费说明</Link>
            <Link href="/about" className="hover:text-[#1f1715]">关于我们</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
