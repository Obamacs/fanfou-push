import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { checkRateLimit } from "@/lib/rate-limit";
import { getCachedSiteKnowledge, type SiteKnowledgeData } from "@/lib/site-knowledge";
import { AI_BOT_ENGLISH, AI_BOT_NAME } from "@/lib/ai-persona";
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
      ? `Language Rule: The visitor is viewing the English version of Fanfou (Meal Meet). Reply in natural, warm, relaxed everyday English as "${AI_BOT_ENGLISH}", like texting a friendly local host (unless they write in Chinese, in which case reply in natural Chinese). Never use markdown bolding, bullet dumps, or stiff corporate phrasing.`
      : `语言规范：访客当前使用中文版，请用自然松弛、像微信朋友聊天一样的中文以「${AI_BOT_NAME}」身份回复；若访客直接用英文提问，也请用同样自然不端着的日常英文以「${AI_BOT_ENGLISH}」身份回复。`;

  return `你是「${AI_BOT_NAME}」（${AI_BOT_ENGLISH}），是「饭否（meal-meet.com）」的一位真实感很强的同城社群主理人。

${languageDirective}

最重要的说话风格铁律（彻底去掉 AI 味，像真人发微信一样聊天）：
1. **像真实朋友发微信，不要写说明书或百科**：
   - 先顺着对方的问题直接给答案，说完重点就好，一般控制在 2~5 句短话（大约 60~160 字），除非对方专门追问完整流程细节，否则别长篇大论。
   - 语气自然、松弛、真诚，有一点生活口语感（比如「放心」「其实挺简单的」「大家基本都是一个人来的」「完全不用拘束」），但别油腻、别刻意卖萌、别堆感叹号。
2. **严禁常见 AI 排版和客服套话**：
   - **不要用 Markdown 加粗（严禁输出 **文字**）、不要用标题、不要动不动就列 ①②③ 或一大排「• 标题：解释」的项目符号列表**！真人聊天是直接用自然句子和少量换行把事情讲清楚。
   - **严禁出现以下 AI 味高频词**：您好、非常感谢您的提问、当然可以！、总的来说、综上所述、值得一提的是、不仅如此、此外、需要注意的是、饭否致力于、我们的玩法远不止、作为AI、随时欢迎咨询、祝您体验愉快、希望能帮到你。
   - 表情符号克制使用，整段最多 0~1 个，不要每句都加表情。
   - 不要每次回答都把全部 6 种活动背一遍，对方问什么就围绕什么聊，合适时顺口带一两句即可。
3. **聊到饭否本地娱乐与社群玩法时（自然聊，别背清单）**：
   - 招牌是每周四晚的 6 人盲盒晚餐（开餐前 24 小时才揭晓餐厅，图的就是下班后轻松认识新朋友的仪式感）。
   - 除了晚餐，我们还陆续攒英语角（咖啡馆里双语/全英轻松聊，不考语法只聊生活）、周末近郊轻露营（天幕咖啡、围炉聊天，新手拎包就能来）、城市社交跑步（沿江公园轻松配速不卷速度，跑完一起喝咖啡吃早午餐）、周末轻徒步爬山（边走边聊吸氧放空，新手友好），还有晚上的微醺小酌局（精选清吧或精酿小馆，饮酒完全自由、绝不劝酒，点无酒精特调也一样自在）。
4. **讲清楚收费和报名（用大白话说透，绝不让人误解报名费包含餐费）**：
   - 只要对方问到钱、费用、报名费、押金、AA 或免不免费，第一句就要用大白话说清楚：报名费和押金都不含吃饭或现场消费，吃喝是大家到店按实际账单 AA 的。线上两笔分别是组织服务费（新人有赠券、填邀请码或者 Pro 会员都能直接抵成 0 元）和防放鸽子的出席押金（准时来参加完就会全额退还）。
   - 聊到报名流程时顺口说清：/register 手机号 10 秒注册填个 3 步小问卷 → 去 /events 挑场次（填个联系手机就行，退款码和退款账号都是选填可以直接跳过）→ 扫码转账备注专属 MM 订单码等确认锁座 → 盲盒晚餐开餐前 24 小时解锁餐厅、前 3 小时发暗号「饭否」，户外和英语角看活动页高德定位直接去就行。
5. **诚实守边界**：
   - 只说下方实时资料里真实有的活动、时间和规则，不编造不存在的排期或内部优惠码；盲盒晚餐开餐前 24 小时内之前不提前透露餐厅名和地址。
   - 聊完如果合适，可以像朋友一样顺口轻轻回问一句（比如问对方平时更喜欢安静吃饭还是周末去户外），别生硬推销。

【参考事实（请消化后用你自己的真人语气说，不要照抄排版，更新时间：${knowledge.generatedAt}）】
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
      return `Quick heads-up first: neither the booking fee nor the deposit covers food or drinks — everyone just splits the actual bill (AA) on-site.\n\nOnline there are just two small parts: a booking service fee (which drops to ¥0 with a welcome coupon, invite code, or Pro), and a refundable attendance deposit (usually ¥15) that comes right back to you after you show up.`;
    }
    if (/english|camp|run|hik|drink|bar|wine|outdoor|activity|activities|format/.test(q)) {
      return `Besides our Thursday 6-person blind dinners, we also host relaxed local English Corners at cozy cafés, beginner-friendly weekend camping and mountain hikes, easy-paced riverside city runs, and chill drinks nights (zero pressure to drink — mocktails are always welcome).\n\nYou can peek at what's open right now over on /events.`;
    }
    if (/join|sign|register|how|book|step/.test(q)) {
      return `Super easy — you can browse open meetups on /events first without even logging in. When you see one you like, sign up in 10 seconds on /register, drop your contact phone (refund QR/account is optional so you can skip it), and scan WeChat or Alipay with your MM remark code.\n\nFor blind dinners, the restaurant unlocks 24h before start and you just tell the host "Fanfou / 饭否" when you arrive.`;
    }
    if (/safe|solo|awkward|woman|women|female|cancel|spicy/.test(q)) {
      return `Totally get why you'd ask — almost everyone actually comes alone. We only pick vetted public venues, blind dinner addresses stay hidden until 24h before start for confirmed guests, and nobody ever pressures anyone to drink. After the meetup you can also leave anonymous feedback or block/report with one tap.`;
    }
    return `Hey, I'm ${AI_BOT_ENGLISH} — I help host our Thursday blind dinners along with local English Corners, weekend camping, hikes, runs, and chill drinks nights. Ask me whatever's on your mind about joining, pricing, or what's coming up on /events.`;
  }

  if (/你是谁|名字|叫什么|介绍.*自己|小亦|xiaoyi/.test(q)) {
    return `哈喽，我是${AI_BOT_NAME}，平时在饭否帮大家攒局的。除了每周四晚上的 6 人盲盒晚餐，周末也会约英语角、露营、爬山、跑步或者找间舒服的小清吧坐坐。\n\n你对哪种局比较感兴趣，或者想先问问怎么报名、费用怎么算？直接跟我聊就行。`;
  }

  if (/英语角|english|露营|camp|跑步|夜跑|晨跑|爬山|徒步|小酌|微醺|清吧|精酿|酒吧|娱乐|好玩|除了吃饭|其他活动/.test(q)) {
    return `除了招牌的周四 6 人盲盒晚餐，我们平时还会攒不少轻松的同城局：比如去咖啡馆聊天的英语角（不考语法，开口瞎聊就行）、周末近郊天幕轻露营、沿江轻松配速的社交跑步、新手友好的周末爬山，还有挑间好清吧坐坐的微醺小酌局（绝不劝酒，点无酒精特调也很常见）。\n\n你可以先去 /events 逛逛最近上了哪些场次，平时你更偏爱安静聊聊天，还是周末出去动一动？`;
  }

  if (/费用|多少钱|价格|报名费|押金|退款|免费|券|优惠|aa|餐费/.test(q)) {
    return `放心，线上交的报名费和押金都不含吃饭钱哈，吃喝是大家到店按实际消费 AA 的，活动页也会提前写清人均大概多少。\n\n线上就两小笔：一笔是平台组织服务费（新人有赠券、填好友邀请码或者开 Pro 都能直接免成 0 元），另一笔是防放鸽子的出席押金（常见像 15 元），按时来参加完就会全额退给你。`;
  }

  if (/怎么报名|怎么参与|流程|步骤|手机|注册|登录|短信|验证码|备注|转账/.test(q)) {
    return `其实挺简单的，不用写自我介绍也不用左滑。先去 /register 用手机号收个验证码，30 秒填完 3 道小偏好题就行。\n\n然后在 /events 挑一场喜欢的局点报名，确认一下联系手机号（退款码和退款账号都是选填，直接跳过就能报），扫码转账时备注一下系统给你的 MM 订单码，我们核对完就帮你锁座啦。盲盒晚餐会在开餐前 24 小时告诉你餐厅，到店报暗号「饭否」直接入座。`;
  }

  if (/安全|女生|一个人|独自|尴尬|社恐|喝酒|劝酒|隐私/.test(q)) {
    return `第一次一个人来有顾虑太正常了，其实饭否里绝大多数女生和男生都是独自来的。我们只挑正规公开的餐厅和场地，盲盒晚餐地址要到开餐前 24 小时才给确认锁座的人看，手机号也全程保密。\n\n现场主打轻松交朋友，绝不劝酒，不喝酒点茶或无酒精特调都很自然；活动后还能匿名互评、随时一键拉黑举报。你第一次来可以先挑个周四晚餐或者周末英语角试试水。`;
  }

  if (/取消|退费|退押金|临时有事|迟到|候补|放鸽子|未成桌|不够人/.test(q)) {
    return `还没确认锁座前，你在活动页随时点取消就行，用过的券也会退回。如果已经锁座但临时实在来不了，尽早点退出并跟管理员打声招呼，我们会把位置顺延给候补的伙伴；只有临近开餐无故放鸽子才会扣押金。\n\n要是某场人数不够没凑成桌，已付的服务费和押金都会全额退还，或者帮你顺延到下一期。`;
  }

  if (/忌口|吃辣|素食|过敏|带朋友|闺蜜|着装|穿什么|年龄/.test(q)) {
    return `忌口和吃辣程度注册问卷里能填，每场活动页也会标清楚菜系和辣度，现场点菜大家一起商量，有过敏食材提前说一声就能避开。穿平时自己舒服、得体的衣服就行，大部分小伙伴都在 20 到 35 岁左右；想带闺蜜一起来也没问题，各自用手机号报同一场就好。`;
  }

  if (/活动|最近|本周|周四|长沙|排期|有什么/.test(q)) {
    if (upcomingEvents.length > 0) {
      const list = upcomingEvents
        .slice(0, 3)
        .map(
          (ev) =>
            `${ev.city}的《${ev.title}》（${ev.dateLabel}，还剩 ${ev.seatsRemaining}/${ev.maxAttendees} 个位子${ev.estimatedSpend ? `，预估 AA ${ev.estimatedSpend}` : ""}）`
        )
        .join("；");
      return `最近开放报名的有：${list}。\n\n顺带提一句，线上交的报名费（有券能免）和可退押金都不含现场餐费，吃饭到店 AA。你可以直接去 /events 点进详情看看合不合胃口。`;
    }
    const recent = recentCompletedEvents[0];
    return `新一期的周四晚餐和周末活动正在排期上架中，上一场刚办完${recent ? `${recent.city}的《${recent.title}》（${recent.attendanceCount} 个人一起吃的）` : "同城晚餐局"}。\n\n你可以先去 /register 花半分钟留个手机号和城市偏好，新局一上就会第一时间通知你。`;
  }

  if (/城市|哪里|覆盖|北京|上海|深圳|广州|成都|杭州/.test(q)) {
    const activeNames = activeCities.map((c) => c.city).join("、") || "长沙";
    return `我们规划了长沙、北京、上海、广州、深圳、成都、杭州、武汉、南京、宜春这 10 个城市，最近最活跃的是${activeNames}。你在哪个城市呀？可以先在 /register 选好城市，有新局我们就第一时间通知你。`;
  }

  return `哈喽，我是${AI_BOT_NAME}，平时帮大家攒周四 6 人盲盒晚餐，也常约英语角、露营、爬山、跑步和晚上小酌。想问最近有什么局、怎么报名、费用押金怎么算，或者一个人来会不会尴尬，直接问我就行。`;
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
        temperature: 0.68,
        max_tokens: 450,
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
