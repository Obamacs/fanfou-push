import { getCurrentUser, getDashboardCounts } from "@/lib/get-current-user";
import { Card } from "@/components/ui/card";
import Link from "next/link";
import { Calendar, MessageCircle, Sparkles, ChevronRight } from "lucide-react";

function getChinaGreeting(): string {
  const hourStr = new Intl.DateTimeFormat("en-US", {
    hour: "numeric",
    hour12: false,
    timeZone: "Asia/Shanghai",
  }).format(new Date());
  const hour = Number.parseInt(hourStr, 10);
  if (hour >= 5 && hour < 12) return "早上好";
  if (hour >= 12 && hour < 18) return "下午好";
  return "晚上好";
}

export default async function DashboardPage() {
  const user = await getCurrentUser();
  if (!user) return null;

  const counts = await getDashboardCounts(user.id);
  const upcomingCount = counts.eventAttendances;
  const avgRating = user.averageRating?.toFixed(1) || "暂无";
  const matchCount = counts.matchMemberships;
  const greeting = getChinaGreeting();

  return (
    <div className="page-shell">
      <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:py-12">
        <div className="mb-8 rounded-lg border border-white/70 bg-white/70 p-6 shadow-[0_18px_50px_rgba(80,35,30,0.07)] backdrop-blur-xl sm:p-8">
          <div className="mb-4 inline-flex items-center gap-2 rounded-full bg-[#fff0ef] px-3 py-1.5 text-xs font-semibold text-[#ff2442]">
            <Sparkles className="h-3.5 w-3.5" />
            Dinner week
          </div>
          <h1 className="text-[34px] font-semibold tracking-tight text-[#271f1d] sm:text-5xl">
            {user.name}，{greeting}
          </h1>
          <p className="mt-3 max-w-2xl text-[17px] leading-7 text-[#9d8580]">
            这周想遇见谁？
          </p>
        </div>

        {/* Quick actions — 2 cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-10">
          <Link href="/events" className="group">
            <Card className="surface-card rounded-lg p-6 transition-all hover:-translate-y-0.5 hover:shadow-[0_22px_60px_rgba(80,35,30,0.12)]">
              <div className="mb-5 flex h-10 w-10 items-center justify-center rounded-lg bg-[#ff2442]/10">
                <Calendar className="h-5 w-5 text-[#ff2442]" />
              </div>
              <h3 className="mb-1 text-[17px] font-semibold text-[#271f1d]">预订这周四</h3>
              <p className="mb-4 text-[15px] leading-6 text-[#9d8580]">
                报名参与你所在城市的本周盲盒晚餐
              </p>
              <div className="flex items-center text-[13px] font-medium text-[#ff2442]">
                {upcomingCount > 0 ? `已报名 ${upcomingCount} 场` : "查看报名"}
                <ChevronRight className="w-4 h-4 ml-0.5 group-hover:translate-x-0.5 transition-transform" />
              </div>
            </Card>
          </Link>

          <Link href="/messages" className="group">
            <Card className="surface-card rounded-lg p-6 transition-all hover:-translate-y-0.5 hover:shadow-[0_22px_60px_rgba(80,35,30,0.12)]">
              <div className="mb-5 flex h-10 w-10 items-center justify-center rounded-lg bg-[#ff9500]/10">
                <MessageCircle className="w-5 w-5 text-[#ff9500]" />
              </div>
              <h3 className="mb-1 text-[17px] font-semibold text-[#271f1d]">消息</h3>
              <p className="mb-4 text-[15px] leading-6 text-[#9d8580]">
                和已见面的同桌朋友保持联系
              </p>
              <div className="flex items-center text-[13px] text-[#ff9500] font-medium">
                查看消息
                <ChevronRight className="w-4 h-4 ml-0.5 group-hover:translate-x-0.5 transition-transform" />
              </div>
            </Card>
          </Link>
        </div>

        {/* Stats row */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-10">
          {[
            { value: upcomingCount, label: "待参加", color: "text-[#FF2442]" },
            { value: avgRating, label: "评分", color: "text-[#ff9500]" },
            { value: matchCount, label: "历史同桌", color: "text-[#34c759]" },
            { value: counts.interests, label: "兴趣", color: "text-[#af52de]" },
          ].map((stat) => (
            <Card key={stat.label} className="surface-card rounded-lg p-5 text-center">
              <div className={`text-[28px] font-bold ${stat.color} mb-0.5`}>
                {stat.value}
              </div>
              <div className="text-[13px] text-[#9d8580]">{stat.label}</div>
            </Card>
          ))}
        </div>

        {/* How it works — timeleft.com inspired */}
        <div className="mb-10">
          <h2 className="mb-5 text-[21px] font-semibold text-[#271f1d]">如何参与</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {[
              { step: "1", title: "预订周四座位", desc: "选择你所在城市，报名加入本周四晚的聚餐等候池" },
              { step: "2", title: "匹配与揭晓", desc: "周三算法将为你分配 5 位契合的陌生人，周四揭晓餐厅" },
              { step: "3", title: "出现就好", desc: "周四晚 20:00 准时赴约，享受纯粹的盲盒社交体验" },
            ].map((item) => (
              <Card key={item.step} className="surface-card rounded-lg p-6">
                <div className="mb-4 flex h-8 w-8 items-center justify-center rounded-full bg-[#fff0ef] text-sm font-semibold text-[#ff2442]">
                  {item.step}
                </div>
                <h3 className="mb-2 text-[17px] font-semibold text-[#271f1d]">{item.title}</h3>
                <p className="text-[15px] leading-6 text-[#9d8580]">{item.desc}</p>
              </Card>
            ))}
          </div>
        </div>

        {/* Tips */}
        <Card className="surface-card rounded-lg p-6">
          <h3 className="mb-4 text-[15px] font-semibold text-[#271f1d]">小贴士</h3>
          <div className="space-y-3 text-[15px] leading-6 text-[#9d8580]">
            <p>· 完善个性化问卷能让算法更精准地为你找到契合的同桌</p>
            <p>· 餐厅地址将在活动开始前 24 小时揭晓，保持神秘感</p>
            <p>· 别紧张 — 走进门就知道，每个人都和你一样期待今晚</p>
          </div>
        </Card>
      </div>
    </div>
  );
}
