import { unstable_cache } from "next/cache";
import { db } from "@/lib/db";
import { CITIES, EVENT_TYPES } from "@/lib/constants";
import { getCachedRuntimeSettings } from "@/lib/cached-queries";
import { AI_BOT_FULL_TITLE, AI_BOT_NAME } from "@/lib/ai-persona";

const CST_OFFSET_MS = 8 * 60 * 60 * 1000;

const BUDGET_REFERENCE_PRICES: Record<string, number> = {
  "经济实惠 (￥50-100/人)": 75,
  "中端品质 (￥100-200/人)": 150,
  "轻奢小资 (￥200-350/人)": 275,
  "高端奢华 (￥350+/人)": 400,
};

function computePlatformFee(
  estimatedSpend: string | null | undefined,
  serviceFeeRate: number
): number {
  const refSpend = estimatedSpend || "中端品质 (￥100-200/人)";
  const refPrice = BUDGET_REFERENCE_PRICES[refSpend] || 150;
  return Math.round(refPrice * (serviceFeeRate / 100));
}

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
    titleEn: string | null;
    description: string | null;
    descriptionEn: string | null;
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
    activityMeta: unknown;
    imageUrl: string | null;
  }>;
  recentCompletedEvents: Array<{
    id: string;
    title: string;
    titleEn: string | null;
    description: string | null;
    descriptionEn: string | null;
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
          titleEn: true,
          description: true,
          descriptionEn: true,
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
          activityMeta: true,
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
          titleEn: true,
          description: true,
          descriptionEn: true,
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
        titleEn: ev.titleEn,
        description: ev.description,
        descriptionEn: ev.descriptionEn,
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
        activityMeta: ev.activityMeta,
        imageUrl: ev.imageUrl,
      };
    });

    const recentCompletedEvents = completedEventsRaw.map((ev) => ({
      id: ev.id,
      title: ev.title,
      titleEn: ev.titleEn,
      description: ev.description,
      descriptionEn: ev.descriptionEn,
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
                ev.estimatedSpend ? `预估餐费(现场AA)：${ev.estimatedSpend}` : null,
                ev.estimatedSpicy ? `辣度：${ev.estimatedSpicy}` : null,
                ev.alcoholPolicy ? `饮酒：${ev.alcoholPolicy}` : null,
              ]
                .filter(Boolean)
                .join("，");
              const platformFee = computePlatformFee(
                ev.estimatedSpend,
                runtimeSettings.serviceFeeRate
              );
              const feeText =
                ev.priceAmount > 0
                  ? `费用明细：①报名服务费 ¥${platformFee}（新用户赠券/好友邀请码/Pro会员可抵扣为 ¥0）+ ②出席押金 ¥${ev.priceAmount}（按时赴约后全额原路退还）+ ③餐费不含在内（到店按实际消费现场AA）`
                  : "免押金报名（到店餐费按实际消费现场AA）";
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

## 1. 品牌理念与 AI 主理人身份
- 平台名称：饭否（Meal Meet），官网 https://meal-meet.com
- 你的名字与身份：${AI_BOT_NAME}（${AI_BOT_FULL_TITLE}），温柔松弛、审美在线、热爱城市美食与户外社交的同城主理人。
- Slogan：将陌生人变成朋友。
- 核心与本地娱乐活动矩阵：
  1. **周四盲盒晚餐（Blind Dinner）**：招牌 6 人一桌盲盒晚餐，开餐前 24 小时揭晓神秘餐厅，下班直接赴约。
  2. **同城英语角（English Corner）**：咖啡馆/小馆里的双语或全英圆桌交流，配备轻松话题卡，不考语法只重真实表达与结交朋友。
  3. **户外轻露营（Outdoor Camping）**：周末近郊草坪或山野轻奢露营、天幕手冲咖啡、围炉夜话，新手拎包友好。
  4. **城市社交跑步（City Running）**：沿江步道或公园轻松配速 5K 社交跑，不卷配速，跑完一起喝咖啡吃早午餐。
  5. **周末轻徒步爬山（Hiking）**：城市近郊轻徒步爬山路线，边走边聊、吸氧放空，新手友好。
  6. **微醺小酌局（Tipsy Drinks）**：精选氛围清吧、精酿或葡萄酒小馆，松弛聊天**绝不劝酒**，支持无酒精特调。
- 语言支持：网站默认中文版，右上角支持一键切换中英文（中文 / EN），欢迎海内外朋友与国际友人加入。
- 品牌价值观：友谊优先、真实连接、轻松出现——不需要写长篇个人简介、不需要在手机上左滑右滑、不需要费心找餐厅做攻略，选好时间直接出现就好。

## 2. 如何参与和报名（完整 4 步实操）
1. **手机号快捷注册 + 30 秒问卷（/register）**：
   - 推荐使用「11 位中国大陆手机号 + 阿里云短信验证码」秒速注册登录（验证码 5 分钟有效），也兼容邮箱魔法链接登录（/login）。
   - 完成 30 秒极简偏好问卷（所在城市、年龄段、饮食口味/辣度/饮酒偏好、兴趣标签）。
2. **在活动大厅挑一桌并提交报名（/events，未登录即可公开浏览活动与详情）**：
   - 登录前即可在 /events 浏览全部开放餐桌、时间、城市、预估人均、菜系、辣度与饮酒规则（具体餐厅地址仍严格保密）。收费细则见 /pricing，协议与隐私见 /terms。
   - 点击「报名活动」后（未登录会引导先用手机号登录/注册），在费用确认弹窗中：如有新用户赠券、好友邀请码或 Pro 会员，可在此抵扣平台组织服务费；若账号未填过手机号，会补充 **11 位联系手机号**（严格保密，仅用于成桌提醒与现场联络）。**押金退款码/退款账号为选填项（可直接跳过）**，无需报名时上传，赴约后可原路退还或随时在「个人中心」补填。
3. **扫码转账并备注专属码，等待锁座**：
   - 提交后系统生成专属对账备注码（格式如 \`MM123456\`），并展示微信/支付宝收款码。
   - 扫码转账合并金额（组织服务费 + 可退出席押金），**务必在转账附言/留言中填写该 \`MMxxxxxx\` 备注码**。
   - 管理员核对收款后，报名状态从「待核对」变为「已确认」，席位正式锁定。
4. **静待揭晓，准时赴约**：
   - **开餐前 24 小时**：神秘餐厅具体名称与地址自动向已确认席位者揭晓（并同步发邮件提醒）。
   - **开餐前 3 小时**：发送赴约提醒与「接头暗号」——到店只需告知服务员预订了 **「饭否」** 的桌位即可直接入座，轻松开吃。

## 3. 收费方式完全透明（重点：三笔费用完全独立，报名费 ≠ 餐费！）
**请务必向访客讲清：线上报名时支付的「报名服务费」和「出席押金」都不包含吃饭的餐费，餐费是到店用餐后大家现场 AA 分摊的！**
1. **① 报名费（平台组织服务费，不含餐费）**：
   - 用途：用于餐厅精选筛选、座位预订、同桌匹配与活动组织运营。
   - 计算方式：按活动人均消费档位的 ${runtimeSettings.serviceFeeRate}% 估算（经济实惠 ￥50-100/人 档约 ¥${computePlatformFee("经济实惠 (￥50-100/人)", runtimeSettings.serviceFeeRate)}；中端品质 ￥100-200/人 档约 ¥${computePlatformFee("中端品质 (￥100-200/人)", runtimeSettings.serviceFeeRate)}；轻奢小资 ￥200-350/人 档约 ¥${computePlatformFee("轻奢小资 (￥200-350/人)", runtimeSettings.serviceFeeRate)}；具体以活动报名弹窗为准）。
   - 减免福利：**新用户注册赠券、填写好友邀请码，或开通 Pro 会员，均可将该笔报名服务费直接抵扣为 ¥0**。
2. **② 出席押金（防鸽履约保证金，可全额退还，不含餐费）**：
   - 用途：仅用于防止临时放鸽子，保障每一桌 6 位伙伴都能如约成行。
   - 金额：以具体活动页标示为准（常见如 ¥15）。
   - 退还规则：**只要按时到场赴约，活动结束后经管理员核实出席，24–48 小时内 100% 全额转账退还**至你预留的微信或支付宝实名账户。
3. **③ 现场餐费（到店按实际消费 AA，不含在报名费和押金内）**：
   - 用途：当天在餐厅实际点菜吃喝的餐费。
   - 结算方式：用餐结束后，大家按餐厅实际账单现场 AA 分摊（不喝酒可协商不含酒水费用）。
   - 预算透明：每场活动都会提前写明预估人均预算（如 ￥50-100/人、约 ¥80/人），按预算挑局，无任何隐形消费。
- **举例算账（一目了然）**：
  - 以一场「人均约 ¥80、押金 ¥15、组织服务费 ¥15」的晚餐为例：
    - 报名时线上支付：无券付 ¥30（¥15 组织服务费 + ¥15 可退押金）；使用新人券/好友邀请码/Pro 仅需付 ¥15（全额为可退押金）；
    - 到店吃饭：现场按实际点菜大家 AA（约 ¥80/人）；
    - 吃完履约后：¥15 出席押金原路全额退回！实际花销仅为「现场 AA 餐费 +（无券时的）¥15 报名服务费」。

## 4. 女生独自参加的安全感与边界保障
- **公开精选餐厅**：全部选在口碑好、交通便利的公开品质餐厅，绝非私密场所。
- **24 小时地址保密防踩点**：具体餐厅仅在开餐前 24 小时向已确认参与者揭晓，保护所有参与者隐私。
- **轻松友谊局、绝不劝酒**：6 人小桌以真诚交友和分享生活为主，绝非相亲盘问局；每场活动提前标明饮酒规则，**饮酒完全自由、绝不强迫劝酒**。
- **联系方式保密**：报名填写的手机号与退款实名信息严格保密，仅用于平台提醒与退押金，绝不向其他用户公开。
- **餐后双向守护**：活动结束后支持匿名评价活动与同桌伙伴，互相有好感才可开启站内私信连接；如遇任何令人不适的言行，支持随时一键拉黑与举报，平台严肃处理直至封禁。

## 5. 社恐 / 第一次独自赴约会不会尴尬？
- 几乎所有人都是一个人独自报名、第一次见面，没有小团体排外压力。
- 6 人一桌是经过验证的黄金社交比例（每桌匹配默认最少 ${runtimeSettings.minUsersForMatch} 人、上限 ${runtimeSettings.maxMatchGroupSize} 人）：想聊时接得上话，想安静吃饭听大家聊也完全自在。
- 到店只需向服务员报接头暗号 **「饭否」**，就会被直接引到预订好的餐桌，不会站在门口找不到人。

## 6. 取消报名、候补、迟到与未成桌规则
- **待核对（未确认前）取消**：可随时在活动页点击「取消申请」，已使用的抵扣券会自动释放退回账户。
- **已确认但临时有事**：请尽早在活动页点击「退出活动」并告知管理员，系统会按候补顺序自动把席位递补给下一位伙伴；若临近开餐无故爽约（放鸽子），出席押金将不予退还，以保护同桌其他伙伴的体验。
- **名额已满怎么办（候补队列）**：满员时可点击「加入候补」，只要有人退出，系统会按候补先后顺序自动替补。
- **人数不足未成桌 / 不可抗力取消**：若单场人数未达成桌标准或因特殊情况取消，已支付的服务费与押金将原路退还（或与你协商顺延至下一期）。
- **临时轻微迟到**：提前在活动群或联系管理员知会一声即可，同桌小伙伴会先帮你留位。

## 7. 饮食忌口、着装、年龄与带朋友常见问题
- **不吃辣 / 素食 / 食物过敏**：注册问卷可选择口味与辣度偏好，活动页也会提前写明菜系和辣度；现场点菜自由协商，有过敏食材（如海鲜、花生等）提前告知同桌即可避开或单独点菜。
- **着装要求**：日常得体、自己舒服自在即可（Smart Casual），无需刻意盛装。
- **适合人群**：主要面向 20~35+ 岁城市青年与职场人，匹配时会参考年龄段与兴趣偏好。
- **想和闺蜜/好友一起去**：饭否主打独自赴约拓展新圈子，如果想和朋友同去，请两位分别用各自手机号注册并报名同一场活动（以实际确认席位为准）。

## 8. 付款核对、退款避坑与人工协助
- **转账备注别漏填**：扫码转账时请把 \`MMxxxxxx\` 填在微信/支付宝的「附言/留言/备注」里，方便快速对账；万一忘填，请保留转账截图联系管理员人工核对。
- **退款信息填准确**：选微信退款时请填**微信号（不要填昵称）**，选支付宝请填手机号或邮箱，且**真实姓名必须与账户实名认证一致**，避免打款失败；个人资料页可随时修改。
- **押金退还时效**：按时赴约后，活动结束后由管理员核实出席记录并陆续原路退回。
- **遇到紧急情况或异常**：如遇支付核对、临时变动或现场求助，可通过站内活动页/活动群聊或官方联系渠道联系管理员协助处理。

## 9. 覆盖城市、活动类型与社区标签
- 计划覆盖城市（${CITIES.length}城）：${CITIES.join("、")}
- 当前用户活跃城市分布：${activeCities.map((c) => `${c.city}`).join("、") || "长沙等主要城市"}（目前以长沙最活跃）
- 支持的活动类型：${EVENT_TYPES.join("、")}
- 社区兴趣标签（部分）：${interests.slice(0, 25).join("、") || "美食、旅游、运动、电影、音乐、阅读、摄影、咖啡文化"}

## 10. 当前开放报名的最新活动（实时数据库）
${upcomingSection}

## 11. 近期已完成活动案例
${completedSection}
${reviewsSection ? `\n## 12. 用户真实评价摘录\n${reviewsSection}` : ""}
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
          titleEn: ev.titleEn,
          description: ev.description,
          descriptionEn: ev.descriptionEn,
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
          activityMeta: ev.activityMeta,
          imageUrl: ev.imageUrl,
        })),
        recentCompletedEvents,
        interests: interests.slice(0, 18),
      },
      knowledgeText,
    };
  },
  ["site-knowledge-v4"],
  { tags: ["site-knowledge"], revalidate: 300 }
);
