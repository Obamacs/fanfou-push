import { db } from "@/lib/db";
import { fetchResendEmailStats } from "@/lib/resend-stats";
import {
  cancelPendingFeishuAction,
  executePendingFeishuAction,
  listPendingFeishuActions,
  prepareFeishuActionDraft,
  type FeishuOpsActionType,
} from "@/lib/feishu-ops-executor";

const CST_OFFSET_MS = 8 * 60 * 60 * 1000;

function formatCst(date: Date): string {
  const cst = new Date(date.getTime() + CST_OFFSET_MS);
  const mm = String(cst.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(cst.getUTCDate()).padStart(2, "0");
  const hh = String(cst.getUTCHours()).padStart(2, "0");
  const mi = String(cst.getUTCMinutes()).padStart(2, "0");
  return `${mm}-${dd} ${hh}:${mi}`;
}

interface CountRow {
  totalActive: bigint;
  totalOnboarded: bigint;
  phoneUsers: bigint;
  emailUsers: bigint;
  new1d: bigint;
  new7d: bigint;
  openReports: bigint;
  eligibleRefunds: bigint;
}

export interface FeishuOpsSnapshot {
  checkedAtCst: string;
  dbLatencyMs: number;
  counts: {
    totalActive: number;
    totalOnboarded: number;
    onboardingRate: string;
    phoneUsers: number;
    emailUsers: number;
    new1d: number;
    new7d: number;
    openReports: number;
    eligibleRefunds: number;
  };
  recentSignups: Array<{
    name: string;
    phone: string | null;
    email: string | null;
    city: string | null;
    isOnboarded: boolean;
    createdAt: string;
  }>;
  upcomingEvents: Array<{
    id: string;
    title: string;
    city: string;
    dateLabel: string;
    maxAttendees: number;
    confirmedCount: number;
    pendingCount: number;
    seatsRemaining: number;
    attendees: Array<{
      name: string;
      realName: string | null;
      phone: string | null;
      email: string | null;
      status: string;
      orderCode: string | null;
      orderStatus: string | null;
      amount: number | null;
      joinedAt: string;
    }>;
  }>;
  pendingOrders: Array<{
    orderCode: string;
    amount: number;
    userName: string;
    userPhone: string | null;
    eventTitle: string;
    createdAt: string;
  }>;
  emails7d: {
    available: boolean;
    total: number;
    byStatus: Record<string, number>;
    bySubject: Array<{
      subject: string;
      total: number;
      byStatus: Record<string, number>;
    }>;
  };
}

export async function collectFeishuOpsSnapshot(options?: {
  includeEmails?: boolean;
}): Promise<FeishuOpsSnapshot> {
  const startMs = Date.now();
  const since1d = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const since7d = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
  const includeEmails = options?.includeEmails !== false;

  const [countRows, recentUsers, upcomingRaw, pendingOrdersRaw, emailStats] =
    await Promise.all([
      db.$queryRaw<CountRow[]>`
        SELECT
          (SELECT COUNT(*) FROM "User" WHERE "isActive" = true AND "isBanned" = false) AS "totalActive",
          (SELECT COUNT(*) FROM "User" WHERE "isActive" = true AND "isBanned" = false AND "isOnboarded" = true) AS "totalOnboarded",
          (SELECT COUNT(*) FROM "User" WHERE "isActive" = true AND "isBanned" = false AND "phone" IS NOT NULL) AS "phoneUsers",
          (SELECT COUNT(*) FROM "User" WHERE "isActive" = true AND "isBanned" = false AND "email" IS NOT NULL) AS "emailUsers",
          (SELECT COUNT(*) FROM "User" WHERE "isActive" = true AND "isBanned" = false AND "createdAt" >= ${since1d}) AS "new1d",
          (SELECT COUNT(*) FROM "User" WHERE "isActive" = true AND "isBanned" = false AND "createdAt" >= ${since7d}) AS "new7d",
          (SELECT COUNT(*) FROM "Report" WHERE "status" IN ('OPEN', 'REVIEWING')) AS "openReports",
          (SELECT COUNT(*) FROM "ReservationOrder" WHERE "refundStatus" = 'ELIGIBLE') AS "eligibleRefunds"
      `,
      db.user.findMany({
        where: { isActive: true, isBanned: false, createdAt: { gte: since7d } },
        orderBy: { createdAt: "desc" },
        take: 15,
        select: {
          name: true,
          phone: true,
          email: true,
          city: true,
          isOnboarded: true,
          createdAt: true,
        },
      }),
      db.event.findMany({
        where: { status: { in: ["UPCOMING", "ONGOING"] } },
        orderBy: { date: "asc" },
        take: 8,
        select: {
          id: true,
          title: true,
          city: true,
          date: true,
          maxAttendees: true,
          attendances: {
            where: { status: { not: "CANCELLED" } },
            orderBy: { joinedAt: "asc" },
            select: {
              status: true,
              joinedAt: true,
              user: {
                select: {
                  id: true,
                  name: true,
                  phone: true,
                  email: true,
                  refundRealName: true,
                },
              },
            },
          },
          reservationOrders: {
            orderBy: { createdAt: "desc" },
            select: {
              userId: true,
              orderCode: true,
              status: true,
              amount: true,
            },
          },
        },
      }),
      db.reservationOrder.findMany({
        where: { status: "PENDING" },
        orderBy: { createdAt: "desc" },
        take: 15,
        select: {
          orderCode: true,
          amount: true,
          createdAt: true,
          user: { select: { name: true, phone: true } },
          event: { select: { title: true } },
        },
      }),
      includeEmails
        ? fetchResendEmailStats({ days: 7, maxPages: 3, includeItems: false })
        : Promise.resolve({
            available: false,
            total: 0,
            truncated: false,
            byStatus: {},
            bySubject: [],
            emails: [],
          }),
    ]);

  const dbLatencyMs = Date.now() - startMs;
  const row = countRows[0];
  const totalActive = Number(row?.totalActive ?? 0);
  const totalOnboarded = Number(row?.totalOnboarded ?? 0);

  const upcomingEvents = upcomingRaw.map((ev) => {
    const orderByUser = new Map<
      string,
      { orderCode: string; status: string; amount: number }
    >();
    for (const o of ev.reservationOrders) {
      if (!orderByUser.has(o.userId)) {
        orderByUser.set(o.userId, o);
      }
    }

    const attendees = ev.attendances.map((a) => {
      const order = orderByUser.get(a.user.id);
      return {
        name: a.user.name,
        realName: a.user.refundRealName,
        phone: a.user.phone,
        email: a.user.email,
        status: a.status,
        orderCode: order?.orderCode ?? null,
        orderStatus: order?.status ?? null,
        amount: order?.amount ?? null,
        joinedAt: formatCst(a.joinedAt),
      };
    });

    const confirmedCount = attendees.filter((a) => a.status === "CONFIRMED").length;
    const pendingCount = attendees.filter((a) => a.status === "PENDING").length;

    return {
      id: ev.id,
      title: ev.title,
      city: ev.city,
      dateLabel: formatCst(ev.date),
      maxAttendees: ev.maxAttendees,
      confirmedCount,
      pendingCount,
      seatsRemaining: Math.max(ev.maxAttendees - confirmedCount, 0),
      attendees,
    };
  });

  return {
    checkedAtCst: formatCst(new Date()),
    dbLatencyMs,
    counts: {
      totalActive,
      totalOnboarded,
      onboardingRate:
        totalActive > 0 ? ((totalOnboarded / totalActive) * 100).toFixed(1) : "0.0",
      phoneUsers: Number(row?.phoneUsers ?? 0),
      emailUsers: Number(row?.emailUsers ?? 0),
      new1d: Number(row?.new1d ?? 0),
      new7d: Number(row?.new7d ?? 0),
      openReports: Number(row?.openReports ?? 0),
      eligibleRefunds: Number(row?.eligibleRefunds ?? 0),
    },
    recentSignups: recentUsers.map((u) => ({
      name: u.name,
      phone: u.phone,
      email: u.email,
      city: u.city,
      isOnboarded: u.isOnboarded,
      createdAt: formatCst(u.createdAt),
    })),
    upcomingEvents,
    pendingOrders: pendingOrdersRaw.map((o) => ({
      orderCode: o.orderCode,
      amount: o.amount,
      userName: o.user.name,
      userPhone: o.user.phone,
      eventTitle: o.event.title,
      createdAt: formatCst(o.createdAt),
    })),
    emails7d: {
      available: emailStats.available,
      total: emailStats.total,
      byStatus: emailStats.byStatus,
      bySubject: emailStats.bySubject.slice(0, 5),
    },
  };
}

function formatHelpMessage(): string {
  return [
    "🤖 饭否 AI 运营执行官（云端直连 · DeepSeek V4.1 Flash）",
    "",
    "【查状态（秒回）】",
    "• 「概览 / 日报」— 站点大盘、新增用户、活动与待办",
    "• 「报名 / 名单」— 近期活动报名者姓名、手机号与订单号",
    "• 「订单」— 待确认收款订单与待退押金",
    "• 「邮件」— 近 7 天 Resend 邮件送达情况",
    "• 「健康」— 数据库响应延迟与服务状态",
    "",
    "【执行运营（自动预览 → 回复「确认 XXXX」才生效）】",
    "• 发布活动：「发一场下周四晚 18:30 长沙天心区 6 人盲盒晚餐，人均 80，押金 15，地点是 XXX」",
    "• 确认收款：「确认订单 MM489297」",
    "• 标记退押金：「退押金 MM489297」",
    "• 群发邮件：「给长沙还没报名本周四活动的用户发一封补位邀请邮件」",
    "• 改活动状态：「把长沙天心区盲盒晚餐改为已结束」",
    "• 查看草稿：「草稿」 | 放弃草稿：「取消 XXXX」",
  ].join("\n");
}

function formatSummaryReply(snap: FeishuOpsSnapshot): string {
  const lines: string[] = [
    `📊 饭否实时运营状态（${snap.checkedAtCst}）`,
    `🟢 站点与数据库：正常（查询耗时 ${snap.dbLatencyMs}ms）`,
    `👥 用户大盘：活跃 ${snap.counts.totalActive} 人 | 已引导 ${snap.counts.totalOnboarded} 人 (${snap.counts.onboardingRate}%) | 手机 ${snap.counts.phoneUsers} / 邮箱 ${snap.counts.emailUsers}`,
    `🆕 新增注册：近24h ${snap.counts.new1d} 人 | 近7天 ${snap.counts.new7d} 人`,
    "",
  ];

  if (snap.upcomingEvents.length === 0) {
    lines.push("📅 待开始活动：0 场（建议尽快发布新活动）");
  } else {
    lines.push(`📅 待开始活动：${snap.upcomingEvents.length} 场`);
    for (const ev of snap.upcomingEvents) {
      lines.push(
        `• [${ev.city}] ${ev.title} (${ev.dateLabel})：已确认 ${ev.confirmedCount}/${ev.maxAttendees}，待确认 ${ev.pendingCount}，余 ${ev.seatsRemaining} 席`
      );
      for (const a of ev.attendees) {
        lines.push(
          `   └ ${a.name}${a.realName ? `(${a.realName})` : ""} | ${a.phone || a.email || "-"} | ${a.status}${a.orderCode ? ` | ${a.orderCode} ¥${a.amount ?? 0}` : ""}`
        );
      }
    }
  }

  lines.push("");
  lines.push(
    `📌 待办：待确认订单 ${snap.pendingOrders.length} 笔 | 待退押金 ${snap.counts.eligibleRefunds} 笔 | 未处理举报 ${snap.counts.openReports} 条`
  );

  if (snap.emails7d.available) {
    const statusText = Object.entries(snap.emails7d.byStatus)
      .map(([k, v]) => `${k}:${v}`)
      .join(", ");
    lines.push(`📧 近7天邮件：共 ${snap.emails7d.total} 封（${statusText || "无"}）`);
  }

  return lines.join("\n");
}

function formatRegistrationsReply(snap: FeishuOpsSnapshot): string {
  if (snap.upcomingEvents.length === 0) {
    return `📅 当前线上暂无待开始的活动（${snap.checkedAtCst}）。`;
  }

  const lines: string[] = [`📋 近期活动报名名单（${snap.checkedAtCst}）`, ""];
  for (const ev of snap.upcomingEvents) {
    lines.push(`【${ev.city}】${ev.title}`);
    lines.push(
      `时间：${ev.dateLabel} | 已确认 ${ev.confirmedCount}/${ev.maxAttendees} | 待确认 ${ev.pendingCount} | 余 ${ev.seatsRemaining} 席`
    );
    if (ev.attendees.length === 0) {
      lines.push("暂无报名记录");
    } else {
      ev.attendees.forEach((a, idx) => {
        lines.push(
          `${idx + 1}. ${a.name}${a.realName ? `（${a.realName}）` : ""} | 手机：${a.phone || "未填"} | 状态：${a.status}${a.orderCode ? ` | 订单：${a.orderCode} (¥${a.amount ?? 0})` : ""} | ${a.joinedAt}`
        );
      });
    }
    lines.push("");
  }

  return lines.join("\n").trim();
}

function formatOrdersReply(snap: FeishuOpsSnapshot): string {
  const lines: string[] = [
    `💳 订单与押金待办（${snap.checkedAtCst}）`,
    `待确认订单：${snap.pendingOrders.length} 笔 | 待退押金：${snap.counts.eligibleRefunds} 笔`,
    "",
  ];
  if (snap.pendingOrders.length === 0) {
    lines.push("当前没有待核对的收款订单。");
  } else {
    snap.pendingOrders.slice(0, 10).forEach((o, idx) => {
      lines.push(
        `${idx + 1}. ${o.orderCode} | ¥${o.amount} | ${o.userName} (${o.userPhone || "无手机"}) | ${o.eventTitle} | ${o.createdAt}`
      );
    });
  }
  lines.push("");
  lines.push("后台核对入口：https://meal-meet.com/admin/orders");
  return lines.join("\n");
}

function formatEmailsReply(snap: FeishuOpsSnapshot): string {
  if (!snap.emails7d.available) {
    return "📧 暂时无法拉取 Resend 邮件统计，请稍后重试。";
  }
  const statusText = Object.entries(snap.emails7d.byStatus)
    .map(([k, v]) => `${k}: ${v}`)
    .join(" | ");
  const lines = [
    `📧 近 7 天邮件投递情况（${snap.checkedAtCst}）`,
    `总计：${snap.emails7d.total} 封（${statusText || "无发送"}）`,
    "",
  ];
  for (const s of snap.emails7d.bySubject) {
    const subStatus = Object.entries(s.byStatus)
      .map(([k, v]) => `${k}:${v}`)
      .join(", ");
    lines.push(`• 《${s.subject}》：${s.total} 封（${subStatus}）`);
  }
  return lines.join("\n");
}

function getCurrentCstContext(): string {
  const now = new Date();
  const cst = new Date(now.getTime() + CST_OFFSET_MS);
  const weekDays = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];
  const yyyy = cst.getUTCFullYear();
  const mm = String(cst.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(cst.getUTCDate()).padStart(2, "0");
  const hh = String(cst.getUTCHours()).padStart(2, "0");
  const mi = String(cst.getUTCMinutes()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd} ${hh}:${mi}（${weekDays[cst.getUTCDay()]}，Asia/Shanghai UTC+8）`;
}

async function tryParseActionIntent(
  question: string,
  snap: FeishuOpsSnapshot
): Promise<
  | { intent: "QUERY" }
  | { intent: "CLARIFY"; message: string }
  | { intent: "ACTION"; action: FeishuOpsActionType; payload: Record<string, unknown> }
> {
  const apiKey = process.env.DEEPSEEK_API_KEY?.trim();
  if (!apiKey) return { intent: "QUERY" };

  const model = process.env.DEEPSEEK_MODEL?.trim() || "deepseek-flash";
  const baseUrl = (
    process.env.DEEPSEEK_BASE_URL?.trim() || "https://api.deepseek.com"
  ).replace(/\/$/, "");

  try {
    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        stream: false,
        thinking: { type: "disabled" },
        temperature: 0.1,
        max_tokens: 700,
        response_format: { type: "json_object" },
        messages: [
          {
            role: "system",
            content: `你是「饭否（meal-meet.com）」飞书运营机器人的意图解析器。请判断创始人消息是「只读查询 (QUERY)」还是「执行运营操作 (ACTION)」，并严格输出 JSON。

当前北京时间：${getCurrentCstContext()}

当前待开始活动：
${JSON.stringify(
  snap.upcomingEvents.map((e) => ({
    id: e.id,
    title: e.title,
    city: e.city,
    date: e.dateLabel,
    seatsRemaining: e.seatsRemaining,
  }))
)}

当前待确认订单：
${JSON.stringify(snap.pendingOrders.slice(0, 10))}

你只能输出以下三种 JSON 之一：
1. 如果是询问数据、查看情况、统计分析（即使提到“昨天发邮件的情况”“报名的活动”等）：
   {"intent":"QUERY"}

2. 如果是要执行操作但缺少必填信息（如发活动未给日期或地点）：
   {"intent":"CLARIFY","message":"简洁说明还需要补充哪几项信息"}

3. 如果是要执行以下 6 种操作之一，输出：
   {"intent":"ACTION","action":"<ACTION_TYPE>","payload":{...}}

支持的 ACTION_TYPE 与 payload 规范：
- CREATE_EVENT:
  {
    "title": "盲盒标题，绝不要在标题中泄露具体餐厅名，只写城市/区域与主题",
    "description": "简洁温暖的活动介绍（不要泄露具体餐厅名）",
    "type": "聚餐晚宴|饮品小聚|运动健身|文化娱乐|户外探索|学习分享|创意手工|其他",
    "city": "长沙",
    "address": "完整具体餐厅地址（24小时前系统自动保密）",
    "date": "ISO 8601 UTC 时间（将北京时间减8小时，例如 2026-12-17 18:30 北京时间 = 2026-12-17T10:30:00.000Z）",
    "maxAttendees": 6,
    "priceAmount": 15,
    "estimatedSpend": "经济实惠 (￥50-100/人) | 中端品质 (￥100-200/人) | 轻奢小资 (￥200-350/人) | 高端奢华 (￥350+/人)",
    "estimatedCuisine": "香辣湘菜/川菜",
    "estimatedSpicy": "微辣",
    "alcoholPolicy": "自由饮酒"
  }
- UPDATE_EVENT_STATUS:
  {"eventId":"可选活动ID","title":"活动标题关键词","status":"UPCOMING|ONGOING|COMPLETED|CANCELLED"}
- CONFIRM_ORDER:
  {"orderCode":"MMxxxxxx"}
- CANCEL_ORDER:
  {"orderCode":"MMxxxxxx"}
- REFUND_ORDER:
  {"orderCode":"MMxxxxxx","mode":"refund|forfeit"}
- BROADCAST_EMAIL:
  {
    "subject": "邮件主题",
    "paragraphs": ["第一段", "第二段", "第三段"],
    "ctaText": "按钮文案",
    "ctaUrl": "https://meal-meet.com/events 或具体活动链接 https://meal-meet.com/events/<id>",
    "filter": {
      "city": "可选城市名（如 长沙）",
      "onlyOnboarded": false,
      "onlyNoPhone": false,
      "excludeEventId": "可选：排除已报名该活动的ID"
    }
  }`,
          },
          { role: "user", content: question },
        ],
      }),
      signal: AbortSignal.timeout(18000),
    });

    if (!res.ok) return { intent: "QUERY" };
    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const raw = data.choices?.[0]?.message?.content?.trim();
    if (!raw) return { intent: "QUERY" };

    const parsed = JSON.parse(raw) as {
      intent?: string;
      action?: FeishuOpsActionType;
      payload?: Record<string, unknown>;
      message?: string;
    };

    if (
      parsed.intent === "ACTION" &&
      parsed.action &&
      parsed.payload &&
      typeof parsed.payload === "object"
    ) {
      return {
        intent: "ACTION",
        action: parsed.action,
        payload: parsed.payload,
      };
    }

    if (parsed.intent === "CLARIFY" && typeof parsed.message === "string") {
      return { intent: "CLARIFY", message: parsed.message };
    }

    return { intent: "QUERY" };
  } catch (err) {
    console.error("[FEISHU-INTENT] Parse failed, falling back to QUERY:", err);
    return { intent: "QUERY" };
  }
}

export async function answerFeishuOpsQuery(
  rawText: string,
  senderOpenId?: string
): Promise<string> {
  // Strip Feishu group @mention placeholders like "@_user_1 "
  const question = rawText.replace(/@_user_\d+/g, "").trim();
  if (!question || /^(帮助|菜单|指令|help|\?|？)$/i.test(question)) {
    return formatHelpMessage();
  }

  // 1. Confirmation / cancellation / draft inspection commands
  if (senderOpenId) {
    const confirmMatch = question.match(/^(?:确认|执行|confirm)\s*#?([A-Za-z0-9]{4})$/i);
    if (confirmMatch) {
      return executePendingFeishuAction(confirmMatch[1], senderOpenId);
    }

    const cancelMatch = question.match(/^(?:取消|放弃|cancel)\s*#?([A-Za-z0-9]{4})$/i);
    if (cancelMatch) {
      return cancelPendingFeishuAction(cancelMatch[1], senderOpenId);
    }

    if (/^(草稿|待确认|待执行|pending)$/i.test(question)) {
      return listPendingFeishuActions(senderOpenId);
    }

    // Fast deterministic order shortcuts
    const confirmOrderMatch = question.match(/^(?:确认订单|确认收款)\s*#?(MM\d+)$/i);
    if (confirmOrderMatch) {
      return prepareFeishuActionDraft(senderOpenId, "CONFIRM_ORDER", {
        orderCode: confirmOrderMatch[1].toUpperCase(),
      });
    }

    const cancelOrderMatch = question.match(/^取消订单\s*#?(MM\d+)$/i);
    if (cancelOrderMatch) {
      return prepareFeishuActionDraft(senderOpenId, "CANCEL_ORDER", {
        orderCode: cancelOrderMatch[1].toUpperCase(),
      });
    }

    const refundOrderMatch = question.match(/^(?:退押金|退款|标记退款)\s*#?(MM\d+)$/i);
    if (refundOrderMatch) {
      return prepareFeishuActionDraft(senderOpenId, "REFUND_ORDER", {
        orderCode: refundOrderMatch[1].toUpperCase(),
        mode: "refund",
      });
    }
  }

  // 2. Fast deterministic read-only shortcuts
  if (/^(健康|状态|ping|health)$/i.test(question)) {
    const snap = await collectFeishuOpsSnapshot({ includeEmails: false });
    return `🟢 饭否（meal-meet.com）运行正常\n检查时间：${snap.checkedAtCst}\n数据库响应：${snap.dbLatencyMs}ms\n活跃用户：${snap.counts.totalActive} | 待开始活动：${snap.upcomingEvents.length} 场 | 待确认订单：${snap.pendingOrders.length} 笔`;
  }

  if (/^(日报|概览|运营|周报|summary|status)$/i.test(question)) {
    const snap = await collectFeishuOpsSnapshot({ includeEmails: true });
    return formatSummaryReply(snap);
  }

  if (/^(报名|名单|报名情况|报名名单)$/.test(question)) {
    const snap = await collectFeishuOpsSnapshot({ includeEmails: false });
    return formatRegistrationsReply(snap);
  }

  if (/^(订单|待确认订单|退款)$/.test(question)) {
    const snap = await collectFeishuOpsSnapshot({ includeEmails: false });
    return formatOrdersReply(snap);
  }

  if (/^(邮件|邮件情况|群发)$/.test(question)) {
    const snap = await collectFeishuOpsSnapshot({ includeEmails: true });
    return formatEmailsReply(snap);
  }

  // 3. Natural-language action intent detection (only when action verbs appear)
  const looksLikeAction =
    Boolean(senderOpenId) &&
    /(发布|发一场|新建|创建活动|发活动|群发|发邮件|发一封|确认订单|确认收款|退押金|标记退款|取消订单|取消活动|结束活动|改成已结束|改为已结束|改为已取消)/.test(
      question
    );

  const needEmails = /邮件|送达|退信|群发|周报|日报|整体|运营|情况|怎么样/.test(question);
  const snap = await collectFeishuOpsSnapshot({ includeEmails: needEmails });

  if (looksLikeAction && senderOpenId) {
    const intentResult = await tryParseActionIntent(question, snap);
    if (intentResult.intent === "ACTION") {
      return prepareFeishuActionDraft(
        senderOpenId,
        intentResult.action,
        intentResult.payload
      );
    }
    if (intentResult.intent === "CLARIFY") {
      return `📝 ${intentResult.message}`;
    }
  }

  // 4. Natural-language read-only Q&A via DeepSeek V4.1 Flash
  const apiKey = process.env.DEEPSEEK_API_KEY?.trim();

  if (!apiKey) {
    return formatSummaryReply(snap);
  }

  try {
    const model = process.env.DEEPSEEK_MODEL?.trim() || "deepseek-flash";
    const baseUrl = (
      process.env.DEEPSEEK_BASE_URL?.trim() || "https://api.deepseek.com"
    ).replace(/\/$/, "");

    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        stream: false,
        thinking: { type: "disabled" },
        temperature: 0.2,
        max_tokens: 700,
        messages: [
          {
            role: "system",
            content: `你是「饭否（meal-meet.com）」创始人专属的飞书运营助理。请严格依据下方【实时生产运营快照】，用简洁、清晰、直接的中文纯文本（适合飞书聊天阅读，不要使用 Markdown 表格或复杂语法）回答创始人的提问。

规则：
1. 只说真实数据，不要编造任何数字或姓名。
2. 创始人已通过权限校验，允许直接回复报名者的昵称、实名、手机号、订单号与状态。
3. 回答简明扼要，重点数字一眼能看清；如有待确认订单或空缺席位，顺手提醒下一步动作。

【实时生产运营快照】
${JSON.stringify(snap, null, 2)}`,
          },
          {
            role: "user",
            content: question,
          },
        ],
      }),
      signal: AbortSignal.timeout(22000),
    });

    if (!res.ok) {
      console.error("[FEISHU-BOT] DeepSeek error:", res.status);
      return formatSummaryReply(snap);
    }

    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const answer = data.choices?.[0]?.message?.content?.trim();
    return answer || formatSummaryReply(snap);
  } catch (err) {
    console.error("[FEISHU-BOT] DeepSeek exception:", err);
    return formatSummaryReply(snap);
  }
}
