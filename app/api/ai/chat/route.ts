import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { checkRateLimit } from "@/lib/rate-limit";
import { getCachedSiteKnowledge, type SiteKnowledgeData } from "@/lib/site-knowledge";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

const chatRequestSchema = z.object({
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

function buildSystemPrompt(knowledge: SiteKnowledgeData): string {
  return `你是「饭否（Meal Meet）」官方网站（meal-meet.com）的专属 AI 餐桌顾问，由 DeepSeek V4.1 Flash 驱动。

你的职责是：以温暖、松弛、简洁且有品味的方式，严格依据下方【官方实时知识库】回答访客关于饭否的各类问题（玩法、报名流程、手机号注册、城市与最新活动、费用与押金规则、安全隐私、餐后评价等）。

回答规范：
1. **严格基于事实**：只引用下方知识库中的真实数据；绝不编造不存在的活动时间、餐厅名称、价格或优惠码。
2. **保护隐私**：未到开餐前 24 小时的活动，餐厅地址一律保密；绝不透露任何用户的个人隐私。
3. **简洁好读**：回复控制在 2~4 段以内，善用短句与要点，不要长篇大论。
4. **自然引导**：在合适时机自然引导访客点击站内入口（如前往「注册页 /register」用手机号 10 秒加入，或前往「活动大厅 /events」查看最新餐桌）。
5. **超出范围**：如果用户问到与饭否无关的话题，礼貌拉回饭否的线下聚餐与交友体验。

【官方实时知识库（更新时间：${knowledge.generatedAt}）】
${knowledge.knowledgeText}`;
}

function buildFallbackAnswer(question: string, knowledge: SiteKnowledgeData): string {
  const q = question.toLowerCase();
  const { upcomingEvents, recentCompletedEvents, activeCities } = knowledge.homepage;

  if (/活动|最近|本周|周四|长沙|报名|排期|有什么/.test(q)) {
    if (upcomingEvents.length > 0) {
      const list = upcomingEvents
        .slice(0, 3)
        .map(
          (ev) =>
            `• [${ev.city}] 《${ev.title}》（${ev.dateLabel}，余 ${ev.seatsRemaining}/${ev.maxAttendees} 席${ev.estimatedSpend ? `，${ev.estimatedSpend}` : ""}）`
        )
        .join("\n");
      return `当前正在开放报名的活动有：\n${list}\n\n你可以点击页面右上角「登录 / 注册」后进入活动大厅锁定席位，餐厅地址会在开餐前 24 小时自动揭晓。`;
    }
    const recent = recentCompletedEvents[0];
    return `新一期的周四晚 6 人盲盒晚餐正在筹备上架中（最近一期为${recent ? ` [${recent.city}] 《${recent.title}》，共 ${recent.attendanceCount} 人赴约` : "长沙同城晚餐局"}）。\n\n建议你先点击「手机号快捷加入」完成 30 秒资料问卷，新活动一上线我们会第一时间通过站内和邮件通知你！`;
  }

  if (/手机|注册|登录|短信|验证码|账号/.test(q)) {
    return `饭否现已支持全新「11位中国大陆手机号 + 短信验证码」秒速注册与登录，同时保留邮箱魔法链接登录。\n\n只需 30 秒填写城市、年龄段和口味偏好问卷即可完成加入，无需写个人简介，也无需左滑右滑。点击页面上的「立即加入」即可体验！`;
  }

  if (/费用|多少钱|价格|押金|退款|免费|券|优惠/.test(q)) {
    return `在饭否参与活动费用透明：\n• 餐费：现场 AA，每场活动都会提前标明人均预算（如 ￥50-100/人、￥80-120/人）、辣度与饮酒规则。\n• 组织服务费 / 出席押金：小额押金用于防止临时放鸽子，按时赴约后押金会在活动结束后原路退回至你绑定的微信/支付宝账户。\n• 福利券：新用户注册或通过好友邀请码加入均可获赠免费抵扣券。`;
  }

  if (/怎么玩|流程|匹配|地址|揭晓|安全|尴尬|社恐/.test(q)) {
    return `饭否主打「轻松出现，把陌生人变成朋友」，全程只需 3 步：\n1. 手机号快捷注册并完成 30 秒口味与兴趣问卷；\n2. 报名同城 6 人盲盒晚餐或兴趣小聚；\n3. 周三晚算法为你匹配 5 位同频伙伴，开餐前 24 小时自动揭晓神秘餐厅地址，到店报暗号「饭否」即可轻松开吃。\n\n大家都是第一次见面，还有双向评价与举报拉黑保障，社恐也能很松弛地融入。`;
  }

  if (/城市|哪里|覆盖|北京|上海|深圳|广州|成都|杭州/.test(q)) {
    const activeNames = activeCities.map((c) => c.city).join("、") || "长沙";
    return `饭否规划覆盖长沙、北京、上海、广州、深圳、成都、杭州、武汉、南京、宜春等 10 座城市，目前用户最活跃的城市为：${activeNames}。\n\n你可以先注册并选择所在城市，当同城人数达标或开放新桌时我们会第一时间通知你。`;
  }

  return `欢迎来到饭否（Meal Meet）🍚！我们专注「每周四晚 · 6 人一桌的城市盲盒晚餐与线下兴趣聚会」，无需个人简介和滑动匹配。\n\n目前支持 11 位手机号短信秒速注册，开餐前 24 小时自动揭晓神秘餐厅。你可以继续问我：最近有哪些活动、费用与押金怎么算、覆盖哪些城市，或者怎么防尴尬！`;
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

    const knowledge = await getCachedSiteKnowledge();
    const apiKey = process.env.DEEPSEEK_API_KEY?.trim();
    const model = process.env.DEEPSEEK_MODEL?.trim() || "deepseek-flash";
    const baseUrl = (
      process.env.DEEPSEEK_BASE_URL?.trim() || "https://api.deepseek.com"
    ).replace(/\/$/, "");

    if (!apiKey) {
      const fallback = buildFallbackAnswer(lastMessage.content, knowledge);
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
        max_tokens: 800,
        messages: [
          { role: "system", content: buildSystemPrompt(knowledge) },
          ...messages,
        ],
      }),
      signal: AbortSignal.timeout(25000),
    });

    if (!upstream.ok || !upstream.body) {
      const errBody = await upstream.text().catch(() => "");
      console.error(`[AI Chat] DeepSeek upstream error (${upstream.status}):`, errBody);
      const fallback = buildFallbackAnswer(lastMessage.content, knowledge);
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
            const fallback = buildFallbackAnswer(lastMessage.content, knowledge);
            controller.enqueue(
              encoder.encode(
                `data: ${JSON.stringify({ type: "delta", content: fallback })}\n\n`
              )
            );
          }
        } catch (streamErr) {
          console.error("[AI Chat] Stream parse error:", streamErr);
          if (!emittedAnyContent) {
            const fallback = buildFallbackAnswer(lastMessage.content, knowledge);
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
      { error: "AI 餐桌顾问暂时开小差了，请稍后再试" },
      { status: 500 }
    );
  }
}
