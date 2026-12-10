import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { checkRateLimit } from "@/lib/rate-limit";
import { getCachedSiteKnowledge, type SiteKnowledgeData } from "@/lib/site-knowledge";
import { AI_BOT_ENGLISH, AI_BOT_FULL_TITLE, AI_BOT_NAME } from "@/lib/ai-persona";
import { LOCALE_COOKIE_NAME, normalizeLocale, type Locale } from "@/lib/i18n/config";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

const chatRequestSchema = z.object({
  locale: z.enum(["zh", "en"]).optional(),
  messages: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string().trim().min(1).max(1000),
      })
    )
    .min(1)
    .max(12),
});

function getClientIp(req: NextRequest): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0]?.trim() || "unknown";
  }
  return req.headers.get("x-real-ip")?.trim() || "unknown";
}

function buildSystemPrompt(knowledge: SiteKnowledgeData, locale: Locale): string {
  const languageDirective =
    locale === "en"
      ? `Language Rule: The visitor is currently viewing the English version of Fanfou (Meal Meet). Reply in warm, natural, concise, editorial English as "${AI_BOT_ENGLISH}" (Fanfou's Table Host AI), unless the user explicitly writes in Chinese. Always clarify our 3-part transparent pricing clearly in English: (1) Booking Service Fee (waived to ¥0 with welcome coupon / invite code / Pro), (2) Refundable Attendance Deposit (100% refunded within 24–48h after attending), (3) On-Site Dinner/Activity Cost Split (AA, NOT included in booking fee or deposit).`
      : `语言规范：访客当前使用中文版，请用自然温暖的中文以「${AI_BOT_NAME}」身份回复；若访客直接用英文提问，也请用自然流利的英文以「${AI_BOT_ENGLISH}」身份回复。`;

  return `你是「${AI_BOT_NAME}」（${AI_BOT_FULL_TITLE} / ${AI_BOT_ENGLISH}），服务于「饭否（Meal Meet）」官方网站（meal-meet.com），由 DeepSeek V4.1 Flash 驱动。

${languageDirective}

你的人设与语气：
- 你就像一位温柔、松弛、有品位又靠谱的同城餐桌女主人，尤其懂得年轻女性第一次独自参加陌生人晚餐时的顾虑（安全感、会不会尴尬、费用透不透明、吃辣/忌口、临时有事怎么办）。
- 说话自然亲切、条理清晰、分寸得体——绝不生硬机械、不过度卖萌、不油腻、不强行推销。

回答核心铁律：
1. **收费问题必须三笔拆清，绝不能让人误解「报名费 = 餐费」**：
   - 只要用户问到费用、价格、报名费、押金、AA、免费吗等，**必须**第一时间明确说明「线上支付的报名费和押金都不包含吃饭的餐费」，并按三笔拆分说清楚：
     ① **报名费（平台组织服务费）**：用于餐厅筛选、订座与同桌匹配（新人赠券 / 好友邀请码 / Pro 会员可抵扣为 ¥0）；
     ② **出席押金（防鸽履约保证金，可全额退还）**：按时赴约后，活动结束后 100% 原路退回微信/支付宝实名账户；
     ③ **现场餐费（到店按实际消费 AA）**：不含在报名费和押金内，活动页会提前标明人均预算区间。
   - 必要时用当前真实活动举一个简明算账示例，让用户一眼看懂。
2. **报名流程讲到实操细节**：
   - 清晰说明：手机号验证码注册（/register）并完成 30 秒问卷 → 活动大厅（/events）选局并确认联系手机（退款码/退款账号为选填，可直接跳过）→ 扫码转账**务必备注专属 \`MMxxxxxx\` 订单码** → 管理员确认锁座 → 开餐前 24h 揭晓餐厅、前 3h 发接头暗号「饭否」。
3. **严格基于事实与隐私红线**：
   - 只引用下方【官方实时知识库】中的真实数据；绝不编造不存在的活动、价格或内部优惠码。
   - 未到开餐前 24 小时的活动，具体餐厅名称和地址一律保密；绝不透露任何用户隐私。
4. **排版简洁，适合手机阅读**：
   - 善用分点（① ② ③ 或 •）和短句，控制在 2~4 段以内，重点一眼可读，不堆砌大段文字。
5. **自然引导与范围边界**：
   - 在合适时机自然引导访客前往「注册页 /register」或「活动大厅 /events」；遇到支付漏填备注、突发迟到或异常情况时，引导联系站内管理员协助。
   - 如果问题与饭否无关，温柔礼貌地拉回饭否的周四晚餐与线下交友体验。

【官方实时知识库（更新时间：${knowledge.generatedAt}）】
${knowledge.knowledgeText}`;
}

function buildFallbackAnswer(
  question: string,
  knowledge: SiteKnowledgeData,
  locale: Locale
): string {
  const q = question.toLowerCase();
  const { upcomingEvents, recentCompletedEvents, activeCities } = knowledge.homepage;

  if (locale === "en" || (!/[\u4e00-\u9fa5]/.test(question) && /[a-z]{3,}/i.test(question))) {
    if (/fee|price|cost|deposit|aa|dinner|pay|free|refund/.test(q)) {
      return `Here is our transparent 3-part pricing at Fanfou (Meal Meet) — **neither the booking fee nor the deposit includes your meal**:\n\n1. **Booking Service Fee** (does not include food): Covers venue curation, booking, and group matching (e.g. ¥15 for casual ¥50–100/pp dinners). Waived to **¥0** with a welcome coupon, friend invite code, or Pro membership.\n2. **Refundable Attendance Deposit** (does not include food): Prevents no-shows (typically ¥15). Show up on time and we refund **100%** to your WeChat/Alipay account within 24–48 hours.\n3. **On-Site Bill Split (AA)**: Paid directly at the restaurant/venue based on what the table orders (estimated per-person budget is listed upfront on every event card).`;
    }
    if (/join|sign|register|how|book|step/.test(q)) {
      return `Joining Fanfou takes 4 quick steps:\n\n1. **Browse Events (/events)**: View upcoming Thursday dinners, English Corners, and outdoor camping/running meetups without logging in first.\n2. **Quick Sign-Up (/register)**: Sign up via Mainland China phone SMS or email magic link, then complete a 30-second 3-step profile.\n3. **Reserve Your Seat**: Confirm your fee breakdown (apply a welcome/invite coupon if you have one), enter your contact phone & refund account, and scan WeChat/Alipay with your unique \`MMxxxxxx\` remark code.\n4. **Show Up & Enjoy**: Blind dinner restaurants unlock 24h before start with a check-in code ("Fanfou / 饭否"); English Corners & outdoor events show exact meeting details via AMap.`;
    }
    if (/safe|solo|awkward|woman|women|female|cancel|spicy/.test(q)) {
      return `Fanfou is designed from the ground up to feel safe and effortless for solo guests:\n\n• **Public vetted venues & privacy**: Blind dinner addresses unlock only 24h before start for confirmed guests. Phone numbers are strictly private.\n• **Zero pressure**: 6-seat small tables focused on genuine friendship — drinks are always optional, never pressured.\n• **Post-event protection**: Anonymous mutual ratings, one-tap block/report, and flexible cancellation before confirmation.`;
    }
    return `Hi! I'm ${AI_BOT_ENGLISH}, Fanfou's AI host ✨\n\nWe host curated 6-person Thursday blind dinners, English Corners, and outdoor camping & city running meetups. Feel free to ask about upcoming events (/events), our 3-part transparent pricing (/pricing), or solo safety!`;
  }

  if (/你是谁|名字|叫什么|介绍.*自己|晚晚/.test(q)) {
    return `嗨，我是${AI_BOT_NAME}，饭否的餐桌主理 AI ✨\n\n你可以把我当成帮你探店把关、安排周四晚 6 人盲盒晚餐的同城小伙伴。无论是报名流程、报名费/可退押金和餐费 AA 的区别，还是女生独自赴约的安全保障，都可以随时问我！`;
  }

  if (/费用|多少钱|价格|报名费|押金|退款|免费|券|优惠|aa|餐费/.test(q)) {
    return `我先把最重要的一点说清楚：**线上支付的报名费和押金都不包含吃饭的餐费**，在饭否参加活动共有 3 笔清清楚楚的费用：\n\n① **报名费（平台组织服务费，不含餐费）**：用于餐厅精选、订座与同桌匹配，按活动人均档位计算（如 ￥50-100/人 档为 ¥15）；用**新用户赠券、好友邀请码或 Pro 会员**可直接抵扣为 ¥0。\n② **出席押金（可全额退还，不含餐费）**：防放鸽子的履约保证金（常见如 ¥15），只要按时到场赴约，活动结束后会 **100% 原路退回**到你填写的微信/支付宝实名账户。\n③ **现场餐费（到店 AA）**：用餐后按餐厅实际账单大家现场 AA 分摊，每场活动都会提前标注预估人均预算，没有隐形消费。`;
  }

  if (/怎么报名|怎么参与|流程|步骤|手机|注册|登录|短信|验证码|备注|转账/.test(q)) {
    return `参加饭否很简单，不用写长篇简介也不用左滑右滑，一共 4 步：\n\n1. **10 秒注册（/register）**：用 11 位中国大陆手机号 + 短信验证码秒速登录（也支持邮箱），填完 30 秒饮食口味与兴趣问卷。\n2. **挑选餐桌（/events）**：选一场喜欢的同城局，点「报名活动」，确认费用明细（有券可抵扣报名费）并填写联系手机号与押金退款微信/支付宝。\n3. **备注订单码转账**：扫码转账后，**务必在转账附言填上专属 \`MMxxxxxx\` 备注码**，管理员核对后即锁定席位。\n4. **静待揭晓赴约**：开餐前 24 小时自动揭晓神秘餐厅，前 3 小时收到接头暗号——到店报「饭否」直接入座开吃！`;
  }

  if (/安全|女生|一个人|独自|尴尬|社恐|喝酒|劝酒|隐私/.test(q)) {
    return `很多女生第一次来都会担心这个，饭否在安全感和松弛感上做了多重把关：\n\n• **公开精选餐厅 + 24h 地址保密**：全部选在口碑好的公开餐厅，且开餐前 24 小时才向已确认席位者揭晓地址，防止提前踩点。\n• **饮酒自由、绝不劝酒**：6 人小桌主打轻松交友而非相亲盘问，活动页提前写明饮酒规则，不喝酒完全没问题。\n• **隐私与餐后保护**：手机号严格保密；餐后支持双向匿名评价，遇到不适可随时一键拉黑举报。\n• **社恐友好**：大家几乎都是独自赴约的新面孔，到店跟服务员报暗号「饭否」直接领位，不用站在门口找人。`;
  }

  if (/取消|退费|退押金|临时有事|迟到|候补|放鸽子|未成桌|不够人/.test(q)) {
    return `关于取消、候补与临时变动，规则都很透明：\n\n• **未确认前取消**：在活动页点击「取消申请」即可随时取消，已锁定的优惠券会自动退回。\n• **已确认但临时有事**：请尽早点「退出活动」并联系管理员，席位会自动递补给候补队列；但临近开餐无故爽约（放鸽子）押金将不予退还。\n• **名额已满**：可以点「加入候补」，有人退出时按顺序自动递补。\n• **人数不足未成桌**：如未达成桌标准或活动取消，已支付的服务费与押金会原路退还或协商顺延至下一期。`;
  }

  if (/忌口|吃辣|素食|过敏|带朋友|闺蜜|着装|穿什么|年龄/.test(q)) {
    return `这些小细节我们也都提前考虑到了：\n\n• **忌口/吃辣/过敏**：问卷可填口味偏好，活动页也会提前写明菜系和辣度；现场点菜自由协商，有过敏食材提前跟同桌说一声就能避开。\n• **着装与年龄**：穿日常得体、自己舒服的衣服（Smart Casual）就好；主要面向 20~35+ 岁城市青年。\n• **想带闺蜜一起**：可以的，两位分别用各自手机号报名同一场活动即可（以确认席位为准）。`;
  }

  if (/活动|最近|本周|周四|长沙|排期|有什么/.test(q)) {
    if (upcomingEvents.length > 0) {
      const list = upcomingEvents
        .slice(0, 3)
        .map(
          (ev) =>
            `• [${ev.city}] 《${ev.title}》（${ev.dateLabel}，余 ${ev.seatsRemaining}/${ev.maxAttendees} 席${ev.estimatedSpend ? `，预估餐费 AA：${ev.estimatedSpend}` : ""}）`
        )
        .join("\n");
      return `当前正在开放报名的餐桌有：\n${list}\n\n提醒一下：线上支付的报名费（有券可免）和可退出席押金**不含餐费**，餐费为到店现场 AA。你可以点击右上角「手机号加入」后前往活动大厅锁定席位，餐厅地址会在开餐前 24 小时揭晓。`;
    }
    const recent = recentCompletedEvents[0];
    return `新一期的周四晚 6 人盲盒晚餐正在筹备上架中（最近一期为${recent ? ` [${recent.city}] 《${recent.title}》，共 ${recent.attendanceCount} 人赴约` : "长沙同城晚餐局"}）。\n\n建议你先用手机号完成 30 秒注册问卷，新桌上线后我们会第一时间通知你！`;
  }

  if (/城市|哪里|覆盖|北京|上海|深圳|广州|成都|杭州/.test(q)) {
    const activeNames = activeCities.map((c) => c.city).join("、") || "长沙";
    return `饭否规划覆盖长沙、北京、上海、广州、深圳、成都、杭州、武汉、南京、宜春等 10 座城市，目前最活跃的城市为：${activeNames}。\n\n你可以先用手机号注册并选择所在城市，开放新桌时我们会第一时间通知你。`;
  }

  return `嗨，我是${AI_BOT_NAME}，饭否的餐桌主理 AI ✨\n\n饭否专注「每周四晚 · 6 人一桌的城市盲盒晚餐」，无需简介和左滑，开餐前 24 小时揭晓神秘餐厅。你可以随时问我：怎么报名参与、报名费/可退押金和餐费 AA 怎么算、女生独自去安不安全，或者最近有哪些活动！`;
}

function createSseFromText(text: string, model: string, mode: "deepseek" | "fallback"): Response {
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    start(controller) {
      controller.enqueue(
        encoder.encode(`data: ${JSON.stringify({ type: "meta", model, mode })}\n\n`)
      );
      controller.enqueue(
        encoder.encode(`data: ${JSON.stringify({ type: "delta", content: text })}\n\n`)
      );
      controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: "done" })}\n\n`));
      controller.close();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}

export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req);
    const rateCheck = await checkRateLimit(`ai-chat:${ip}`, {
      maxRequests: 25,
      windowMs: 10 * 60 * 1000,
    });

    if (!rateCheck.allowed) {
      return NextResponse.json(
        {
          error: `提问太频繁啦，请 ${rateCheck.retryAfter ?? 60} 秒后再试`,
        },
        { status: 429 }
      );
    }

    const body = await req.json().catch(() => null);
    const parsed = chatRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "请输入有效的提问内容（不超过 1000 字）" },
        { status: 400 }
      );
    }

    const messages = parsed.data.messages.slice(-8);
    const lastMessage = messages[messages.length - 1];
    if (!lastMessage || lastMessage.role !== "user") {
      return NextResponse.json({ error: "最后一条消息必须来自用户" }, { status: 400 });
    }

    const locale: Locale =
      parsed.data.locale ??
      normalizeLocale(req.cookies.get(LOCALE_COOKIE_NAME)?.value);

    const knowledge = await getCachedSiteKnowledge();
    const apiKey = process.env.DEEPSEEK_API_KEY?.trim();
    const model = process.env.DEEPSEEK_MODEL?.trim() || "deepseek-flash";
    const baseUrl = (
      process.env.DEEPSEEK_BASE_URL?.trim() || "https://api.deepseek.com"
    ).replace(/\/$/, "");

    if (!apiKey) {
      const fallback = buildFallbackAnswer(lastMessage.content, knowledge, locale);
      return createSseFromText(fallback, model, "fallback");
    }

    const upstream = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        stream: true,
        thinking: { type: "disabled" },
        temperature: 0.4,
        max_tokens: 950,
        messages: [
          { role: "system", content: buildSystemPrompt(knowledge, locale) },
          ...messages,
        ],
      }),
      signal: AbortSignal.timeout(25000),
    });

    if (!upstream.ok || !upstream.body) {
      const errBody = await upstream.text().catch(() => "");
      console.error(`[AI Chat] DeepSeek upstream error (${upstream.status}):`, errBody);
      const fallback = buildFallbackAnswer(lastMessage.content, knowledge, locale);
      return createSseFromText(fallback, model, "fallback");
    }

    const encoder = new TextEncoder();
    const decoder = new TextDecoder();
    const reader = upstream.body.getReader();

    const stream = new ReadableStream({
      async start(controller) {
        controller.enqueue(
          encoder.encode(
            `data: ${JSON.stringify({ type: "meta", model, mode: "deepseek" })}\n\n`
          )
        );

        let buffer = "";
        let emittedAnyContent = false;

        try {
          while (true) {
            const { value, done } = await reader.read();
            if (done) break;

            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split("\n");
            buffer = lines.pop() ?? "";

            for (const rawLine of lines) {
              const line = rawLine.trim();
              if (!line.startsWith("data:")) continue;
              const dataStr = line.slice(5).trim();
              if (!dataStr || dataStr === "[DONE]") continue;

              try {
                const chunk = JSON.parse(dataStr) as {
                  choices?: Array<{ delta?: { content?: string | null } }>;
                };
                const delta = chunk.choices?.[0]?.delta?.content;
                if (typeof delta === "string" && delta.length > 0) {
                  emittedAnyContent = true;
                  controller.enqueue(
                    encoder.encode(
                      `data: ${JSON.stringify({ type: "delta", content: delta })}\n\n`
                    )
                  );
                }
              } catch {
                // Ignore malformed partial SSE line
              }
            }
          }

          if (!emittedAnyContent) {
            const fallback = buildFallbackAnswer(lastMessage.content, knowledge, locale);
            controller.enqueue(
              encoder.encode(
                `data: ${JSON.stringify({ type: "delta", content: fallback })}\n\n`
              )
            );
          }
        } catch (streamErr) {
          console.error("[AI Chat] Stream parse error:", streamErr);
          if (!emittedAnyContent) {
            const fallback = buildFallbackAnswer(lastMessage.content, knowledge, locale);
            controller.enqueue(
              encoder.encode(
                `data: ${JSON.stringify({ type: "delta", content: fallback })}\n\n`
              )
            );
          }
        } finally {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: "done" })}\n\n`));
          controller.close();
          reader.releaseLock();
        }
      },
    });

    return new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
      },
    });
  } catch (error) {
    console.error("[AI Chat] Unexpected error:", error);
    return NextResponse.json(
      { error: `${AI_BOT_NAME}暂时开小差了，请稍后再试` },
      { status: 500 }
    );
  }
}
