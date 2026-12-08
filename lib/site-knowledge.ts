import { unstable_cache } from "next/cache";
import { db } from "@/lib/db";
import { CITIES, EVENT_TYPES } from "@/lib/constants";
import { getCachedRuntimeSettings } from "@/lib/cached-queries";

const CST_OFFSET_MS = 8 * 60 * 60 * 1000;

function formatShanghaiDate(date: Date): string {
  const cst = new Date(date.getTime() + CST_OFFSET_MS);
  const yyyy = cst.getUTCFullYear();
  const mm = String(cst.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(cst.getUTCDate()).padStart(2, "0");
  const hh = String(cst.getUTCHours()).padStart(2, "0");
  const mi = String(cst.getUTCMinutes()).padStart(2, "0");
  const weekDays = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];
  const wd = weekDays[cst.getUTCDay()];
  return `${yyyy}-${mm}-${dd}（${wd}）${hh}:${mi}`;
}

export interface HomepageSnapshot {
  stats: {
    activeCitiesCount: number;
    coveredCitiesCount: number;
    interestTagsCount: number;
    totalEventsCount: number;
    upcomingEventsCount: number;
  };
  activeCities: Array<{ city: string; count: number }>;
  upcomingEvents: Array<{
    id: string;
    title: string;
    description: string | null;
    type: string;
    city: string;
    date: string;
    dateLabel: string;
    maxAttendees: number;
    confirmedCount: number;
    seatsRemaining: number;
    priceAmount: number;
    estimatedSpend: string | null;
    estimatedCuisine: string | null;
    estimatedSpicy: string | null;
    alcoholPolicy: string | null;
    imageUrl: string | null;
  }>;
  recentCompletedEvents: Array<{
    id: string;
    title: string;
    description: string | null;
    type: string;
    city: string;
    dateLabel: string;
    attendanceCount: number;
    estimatedCuisine: string | null;
    estimatedSpend: string | null;
    imageUrl: string | null;
  }>;
  interests: string[];
}

export interface SiteKnowledgeData {
  generatedAt: string;
  homepage: HomepageSnapshot;
  knowledgeText: string;
}

/**
 * Generates live website knowledge & homepage data snapshot directly from Supabase
 * and static brand/product rules. Strictly redacts all PII and unrevealed event addresses.
 */
export const getCachedSiteKnowledge = unstable_cache(
  async (): Promise<SiteKnowledgeData> => {
    const [
      runtimeSettings,
      interestsRaw,
      upcomingEventsRaw,
      completedEventsRaw,
      totalEventsCount,
      cityGroups,
      recentReviewsRaw,
    ] = await Promise.all([
      getCachedRuntimeSettings(),
      db.interest.findMany({
        orderBy: { name: "asc" },
        select: { name: true },
        take: 40,
      }),
      db.event.findMany({
        where: { status: { in: ["UPCOMING", "ONGOING"] } },
        orderBy: { date: "asc" },
        take: 12,
        select: {
          id: true,
          title: true,
          description: true,
          type: true,
          city: true,
          address: true,
          date: true,
          maxAttendees: true,
          priceAmount: true,
          estimatedSpend: true,
          estimatedCuisine: true,
          estimatedSpicy: true,
          alcoholPolicy: true,
          imageUrl: true,
          attendances: {
            where: { status: "CONFIRMED" },
            select: { userId: true },
          },
        },
      }),
      db.event.findMany({
        where: { status: "COMPLETED" },
        orderBy: { date: "desc" },
        take: 6,
        select: {
          id: true,
          title: true,
          description: true,
          type: true,
          city: true,
          date: true,
          estimatedCuisine: true,
          estimatedSpend: true,
          imageUrl: true,
          _count: { select: { attendances: true } },
        },
      }),
      db.event.count({ where: { status: { not: "CANCELLED" } } }),
      db.user.groupBy({
        by: ["city"],
        where: { isActive: true, isBanned: false, city: { not: null } },
        _count: { _all: true },
      }),
      db.eventReview.findMany({
        where: { score: { gte: 4 }, comment: { not: null } },
        orderBy: { createdAt: "desc" },
        take: 6,
        select: {
          score: true,
          comment: true,
          event: { select: { title: true, city: true } },
        },
      }),
    ]);

    const nowMs = Date.now();
    const upcomingEvents = upcomingEventsRaw.map((ev) => {
      const confirmedCount = ev.attendances.length;
      const revealAtMs = ev.date.getTime() - 24 * 60 * 60 * 1000;
      const canShowAddress = nowMs >= revealAtMs;
      return {
        id: ev.id,
        title: ev.title,
        description: ev.description,
        type: ev.type,
        city: ev.city,
        // Never leak unrevealed restaurant address in knowledge text
        revealedAddress: canShowAddress ? ev.address : null,
        date: ev.date.toISOString(),
        dateLabel: formatShanghaiDate(ev.date),
        maxAttendees: ev.maxAttendees,
        confirmedCount,
        seatsRemaining: Math.max(ev.maxAttendees - confirmedCount, 0),
        priceAmount: ev.priceAmount,
        estimatedSpend: ev.estimatedSpend,
        estimatedCuisine: ev.estimatedCuisine,
        estimatedSpicy: ev.estimatedSpicy,
        alcoholPolicy: ev.alcoholPolicy,
        imageUrl: ev.imageUrl,
      };
    });

    const recentCompletedEvents = completedEventsRaw.map((ev) => ({
      id: ev.id,
      title: ev.title,
      description: ev.description,
      type: ev.type,
      city: ev.city,
      dateLabel: formatShanghaiDate(ev.date),
      attendanceCount: ev._count.attendances,
      estimatedCuisine: ev.estimatedCuisine,
      estimatedSpend: ev.estimatedSpend,
      imageUrl: ev.imageUrl,
    }));

    const activeCities = cityGroups
      .filter((g) => Boolean(g.city))
      .map((g) => ({ city: g.city as string, count: g._count._all }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 12);

    const interests = interestsRaw.map((i) => i.name);

    const upcomingSection =
      upcomingEvents.length > 0
        ? upcomingEvents
            .map((ev) => {
              const tags = [
                ev.estimatedCuisine ? `菜系：${ev.estimatedCuisine}` : null,
                ev.estimatedSpend ? `人均：${ev.estimatedSpend}` : null,
                ev.estimatedSpicy ? `辣度：${ev.estimatedSpicy}` : null,
                ev.alcoholPolicy ? `饮酒：${ev.alcoholPolicy}` : null,
              ]
                .filter(Boolean)
                .join("，");
              const feeText =
                ev.priceAmount > 0 ? `活动费用/押金：¥${ev.priceAmount}` : "免费参与";
              const addressText = ev.revealedAddress
                ? `已揭晓地址：${ev.revealedAddress}`
                : "餐厅地址：活动前 24 小时对已确认报名用户自动揭晓";
              return `- [${ev.city}] 《${ev.title}》 | 类型：${ev.type} | 时间：${ev.dateLabel} | 席位：已确认 ${ev.confirmedCount}/${ev.maxAttendees}（余 ${ev.seatsRemaining} 位） | ${feeText} | ${addressText}${tags ? ` | ${tags}` : ""}${ev.description ? ` | 简介：${ev.description}` : ""}`;
            })
            .join("\n")
        : "当前线上暂无处于开放报名状态的新活动，新一期周四晚盲盒晚餐正在筹备上架中。建议先用手机号完成注册与资料问卷，活动上线后会第一时间通知。";

    const completedSection =
      recentCompletedEvents.length > 0
        ? recentCompletedEvents
            .map(
              (ev) =>
                `- [${ev.city}] 《${ev.title}》（${ev.dateLabel}，共 ${ev.attendanceCount} 人参与${ev.estimatedCuisine ? `，${ev.estimatedCuisine}` : ""}${ev.estimatedSpend ? `，${ev.estimatedSpend}` : ""}）`
            )
            .join("\n")
        : "暂无历史活动记录。";

    const reviewsSection =
      recentReviewsRaw.length > 0
        ? recentReviewsRaw
            .map(
              (r) =>
                `- [${r.event.city} · ${r.event.title}] ${r.score}分：「${(r.comment || "").slice(0, 80)}」`
            )
            .join("\n")
        : "";

    const knowledgeText = `
# 饭否（Meal Meet / https://meal-meet.com）官方实时知识库

## 1. 品牌与核心理念
- 名称：饭否（Meal Meet），官网 https://meal-meet.com
- Slogan：将陌生人变成朋友。
- 核心模式：每周四晚 20:00（以及周末/主题活动），6 人一桌的城市盲盒晚餐与线下兴趣聚会。
- 品牌价值观：友谊优先、真实连接、轻松出现——无需写长篇个人简介、无需在手机上左滑右滑匹配、无需费心找餐厅做攻略，选好时间直接出现即可。

## 2. 参与流程（3步）
1. 注册并完成 30 秒问卷（/register）：支持全新「11位中国大陆手机号 + 短信验证码」秒速注册登录，也支持邮箱魔法链接登录。填写城市、年龄段、饮食偏好与兴趣标签。
2. 报名活动或加入周四盲盒等候池（/events）：选择心仪的同城餐桌或兴趣局，支持免费抵扣券或微信/支付宝缴纳小额服务费/出席押金。
3. 揭晓与赴约：周三晚算法为你匹配最契合的 5 位同城伙伴；开餐前 24 小时系统自动发送邮件并揭晓神秘餐厅地址；开餐前 3 小时发送赴约提醒与「接头暗号」（到店告知服务员预订了“饭否”桌位即可）。

## 3. 注册、登录与邀请优惠
- 登录页：/login ；注册页：/register ；关于我们：/about ；活动大厅：/events 。
- 注册方式：优先推荐使用「手机号码 + 短信验证码」（阿里云号码认证服务，安全快捷，5 分钟有效），也兼容邮箱魔法链接登录。
- 邀请奖励与优惠券：新用户注册及使用好友邀请码均可获得免费抵扣优惠券，报名时输入券码即可抵扣服务费。

## 4. 费用、押金与防鸽机制
- 餐饮费用：餐费现场 AA，活动页面会提前标注「人均消费区间」（如 ￥50-100/人、￥80-120/人）、「吃辣要求」与「饮酒规则」。
- 组织服务费与出席押金：部分活动采用「组织服务费 + 出席押金」模式防止临时放鸽子；按时赴约后押金会在活动结束后按规则退回至用户在个人资料中设置的微信/支付宝退款账户。
- 每桌匹配配置：默认最小匹配人数 ${runtimeSettings.minUsersForMatch} 人，每桌上限 ${runtimeSettings.maxMatchGroupSize} 人，匹配确认有效期 ${runtimeSettings.matchExpirationHours} 小时。

## 5. 安全与社区保障
- 餐厅地址隐私保护：具体餐厅地址仅在开餐前 24 小时向已确认参与者揭晓，保护参与者隐私与体验。
- 双向评价与拉黑举报：活动结束后支持对活动与同桌伙伴匿名评价、互相建立私信连接，也支持随时举报或拉黑不当行为用户。

## 6. 覆盖城市与活动类型
- 计划覆盖城市（${CITIES.length}城）：${CITIES.join("、")}
- 当前用户活跃城市分布：${activeCities.map((c) => `${c.city}`).join("、") || "长沙等主要城市"}（目前以长沙最活跃）
- 支持的活动类型：${EVENT_TYPES.join("、")}
- 社区兴趣标签（部分）：${interests.slice(0, 25).join("、") || "美食、旅游、运动、电影、音乐、阅读、摄影、咖啡文化"}

## 7. 当前开放报名的最新活动（实时数据库）
${upcomingSection}

## 8. 近期已完成活动案例
${completedSection}
${reviewsSection ? `\n## 9. 用户真实评价摘录\n${reviewsSection}` : ""}
`.trim();

    return {
      generatedAt: new Date().toISOString(),
      homepage: {
        stats: {
          activeCitiesCount: Math.max(activeCities.length, 1),
          coveredCitiesCount: CITIES.length,
          interestTagsCount: Math.max(interests.length, 20),
          totalEventsCount,
          upcomingEventsCount: upcomingEvents.length,
        },
        activeCities,
        upcomingEvents: upcomingEvents.map((ev) => ({
          id: ev.id,
          title: ev.title,
          description: ev.description,
          type: ev.type,
          city: ev.city,
          date: ev.date,
          dateLabel: ev.dateLabel,
          maxAttendees: ev.maxAttendees,
          confirmedCount: ev.confirmedCount,
          seatsRemaining: ev.seatsRemaining,
          priceAmount: ev.priceAmount,
          estimatedSpend: ev.estimatedSpend,
          estimatedCuisine: ev.estimatedCuisine,
          estimatedSpicy: ev.estimatedSpicy,
          alcoholPolicy: ev.alcoholPolicy,
          imageUrl: ev.imageUrl,
        })),
        recentCompletedEvents,
        interests: interests.slice(0, 18),
      },
      knowledgeText,
    };
  },
  ["site-knowledge-v1"],
  { tags: ["site-knowledge"], revalidate: 300 }
);
