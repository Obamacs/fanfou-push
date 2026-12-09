/**
 * 轻量级业务告警与飞书双向运营通知服务
 * 支持 飞书企业自建应用 (Open API) 及 通用 Webhook。
 */

// 缓存 Feishu Token 以减少接口调用频率
let feishuTokenCache: { token: string; expireAt: number } | null = null;
// 缓存手机号到 open_id 的映射
const mobileOpenIdCache = new Map<string, string>();

export async function getFeishuTenantToken(
  appId?: string,
  appSecret?: string
): Promise<string> {
  const id = (appId ?? process.env.FEISHU_APP_ID)?.trim();
  const secret = (appSecret ?? process.env.FEISHU_APP_SECRET)?.trim();
  if (!id || !secret) {
    throw new Error("FEISHU_APP_ID or FEISHU_APP_SECRET is not configured");
  }

  if (feishuTokenCache && feishuTokenCache.expireAt > Date.now() + 5 * 60 * 1000) {
    return feishuTokenCache.token;
  }

  const res = await fetch(
    "https://open.feishu.cn/open-apis/auth/v3/tenant_access_token/internal",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ app_id: id, app_secret: secret }),
    }
  );

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`Feishu token request failed (${res.status}): ${errText}`);
  }

  const data = await res.json();
  if (data.code !== 0) {
    throw new Error(`Feishu token error (${data.code}): ${data.msg}`);
  }

  feishuTokenCache = {
    token: data.tenant_access_token,
    expireAt: Date.now() + data.expire * 1000,
  };

  return data.tenant_access_token;
}

export async function resolveFeishuRecipient(
  token: string,
  rawId: string
): Promise<{
  receiveIdType: "open_id" | "chat_id" | "union_id" | "email" | "user_id";
  receiveId: string;
}> {
  const id = rawId.trim();

  if (id.startsWith("ou_")) return { receiveIdType: "open_id", receiveId: id };
  if (id.startsWith("oc_")) return { receiveIdType: "chat_id", receiveId: id };
  if (id.startsWith("on_")) return { receiveIdType: "union_id", receiveId: id };
  if (id.includes("@")) return { receiveIdType: "email", receiveId: id };

  // Pure phone number (with optional +86): resolve open_id via Contact API
  if (/^\+?\d{8,15}$/.test(id)) {
    const normalizedMobile = id.startsWith("+") ? id : `+86${id}`;
    const cached = mobileOpenIdCache.get(normalizedMobile);
    if (cached) {
      return { receiveIdType: "open_id", receiveId: cached };
    }

    const mobilesToTry = id.startsWith("+") ? [id] : [id, normalizedMobile];
    const lookupRes = await fetch(
      "https://open.feishu.cn/open-apis/contact/v3/users/batch_get_id?user_id_type=open_id",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json; charset=utf-8",
        },
        body: JSON.stringify({ mobiles: mobilesToTry }),
      }
    );

    const lookupBody = await lookupRes.json().catch(() => null);
    if (!lookupRes.ok || !lookupBody || lookupBody.code !== 0) {
      throw new Error(
        `Feishu mobile lookup failed (${lookupRes.status}): ${JSON.stringify(lookupBody)}`
      );
    }

    const userList: Array<{ user_id?: string }> = lookupBody.data?.user_list ?? [];
    const matched = userList.find(
      (u) => typeof u.user_id === "string" && u.user_id.length > 0
    );
    if (!matched?.user_id) {
      throw new Error(
        "Feishu mobile lookup returned no matching open_id (check app contact scope or use ou_xxx open_id)"
      );
    }

    mobileOpenIdCache.set(normalizedMobile, matched.user_id);
    return { receiveIdType: "open_id", receiveId: matched.user_id };
  }

  return { receiveIdType: "user_id", receiveId: id };
}

/**
 * Resolves the authorized owner's Feishu open_id(s) for interactive Ops Bot access control.
 * Uses FEISHU_ALLOWED_OPEN_IDS (comma-separated) if configured, plus resolves FEISHU_RECEIVE_ID.
 */
export async function getAuthorizedFeishuOpenIds(): Promise<Set<string>> {
  const allowed = new Set<string>();

  const explicit = process.env.FEISHU_ALLOWED_OPEN_IDS?.trim();
  if (explicit) {
    for (const part of explicit.split(",")) {
      const cleaned = part.trim();
      if (cleaned) allowed.add(cleaned);
    }
  }

  const receiveId = process.env.FEISHU_RECEIVE_ID?.trim();
  if (receiveId) {
    if (receiveId.startsWith("ou_")) {
      allowed.add(receiveId);
    } else if (/^\+?\d{8,15}$/.test(receiveId)) {
      try {
        const token = await getFeishuTenantToken();
        const resolved = await resolveFeishuRecipient(token, receiveId);
        if (resolved.receiveIdType === "open_id") {
          allowed.add(resolved.receiveId);
        }
      } catch (err) {
        console.error("[FEISHU-AUTH] Failed to resolve FEISHU_RECEIVE_ID to open_id:", err);
      }
    }
  }

  return allowed;
}

export async function sendFeishuMessageToTarget(
  receiveIdType: "open_id" | "chat_id" | "union_id" | "email" | "user_id",
  receiveId: string,
  text: string,
  logTag: string = "FEISHU-SEND-FAILED"
): Promise<boolean> {
  try {
    const token = await getFeishuTenantToken();
    const res = await fetch(
      `https://open.feishu.cn/open-apis/im/v1/messages?receive_id_type=${receiveIdType}`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json; charset=utf-8",
        },
        body: JSON.stringify({
          receive_id: receiveId,
          msg_type: "text",
          content: JSON.stringify({ text }),
        }),
      }
    );

    const bodyText = await res.text().catch(() => "");
    if (!res.ok) {
      console.error(`[${logTag}] Status: ${res.status}, Body: ${bodyText}`);
      return false;
    }

    try {
      const parsed = JSON.parse(bodyText);
      if (parsed.code !== 0) {
        console.error(`[${logTag}] Code: ${parsed.code}, Msg: ${parsed.msg}`);
        return false;
      }
    } catch {
      // Non-JSON 2xx body
    }

    return true;
  } catch (err) {
    console.error(`[${logTag}] Exception:`, err instanceof Error ? err.message : err);
    return false;
  }
}

export async function replyFeishuMessage(
  messageId: string,
  text: string,
  fallbackChatId?: string
): Promise<boolean> {
  try {
    const token = await getFeishuTenantToken();
    const res = await fetch(
      `https://open.feishu.cn/open-apis/im/v1/messages/${encodeURIComponent(messageId)}/reply`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json; charset=utf-8",
        },
        body: JSON.stringify({
          msg_type: "text",
          content: JSON.stringify({ text }),
        }),
      }
    );

    const bodyText = await res.text().catch(() => "");
    if (res.ok) {
      try {
        const parsed = JSON.parse(bodyText);
        if (parsed.code === 0) return true;
        console.error(`[FEISHU-REPLY-FAILED] Code: ${parsed.code}, Msg: ${parsed.msg}`);
      } catch {
        return true;
      }
    } else {
      console.error(`[FEISHU-REPLY-FAILED] Status: ${res.status}, Body: ${bodyText}`);
    }
  } catch (err) {
    console.error("[FEISHU-REPLY-FAILED] Exception:", err instanceof Error ? err.message : err);
  }

  if (fallbackChatId) {
    return sendFeishuMessageToTarget("chat_id", fallbackChatId, text, "FEISHU-CHAT-FALLBACK");
  }
  return false;
}

async function sendFeishuTextMessage(text: string, logTag: string): Promise<boolean> {
  const feishuAppId = process.env.FEISHU_APP_ID?.trim();
  const feishuAppSecret = process.env.FEISHU_APP_SECRET?.trim();
  const feishuReceiveId = process.env.FEISHU_RECEIVE_ID?.trim();

  if (!feishuAppId || !feishuAppSecret || !feishuReceiveId) {
    return false;
  }

  try {
    const token = await getFeishuTenantToken(feishuAppId, feishuAppSecret);
    const { receiveIdType, receiveId } = await resolveFeishuRecipient(token, feishuReceiveId);
    return sendFeishuMessageToTarget(receiveIdType, receiveId, text, logTag);
  } catch (err) {
    console.error(`[${logTag}] Exception:`, err instanceof Error ? err.message : err);
    return false;
  }
}

export async function sendOpsNotification(title: string, body: string): Promise<boolean> {
  const fullMessage = `【饭否运营简报】${title}\n\n${body}`;
  return sendFeishuTextMessage(fullMessage, "OPS-FEISHU-FAILED");
}

export async function sendAlert(title: string, message: string, context?: unknown) {
  const env = process.env.NODE_ENV === "production" ? "🔴 生产环境" : "🟡 测试环境";
  const ctxStr = context ? `\n\n上下文:\n${JSON.stringify(context, null, 2)}` : "";
  const fullMessage = `【${env} 异常告警】\n主题: ${title}\n描述: ${message}${ctxStr}`;

  // 1. 优先尝试飞书自建应用推送
  const sentViaFeishu = await sendFeishuTextMessage(fullMessage, "ALERT-FEISHU-FAILED");
  if (sentViaFeishu) {
    return;
  }

  // 2. 如果未配置飞书 App 或发送失败，回退到通用 Webhook 方案
  const webhookUrl = process.env.ALERT_WEBHOOK_URL;
  if (!webhookUrl) {
    console.warn("[ALERT-DISABLED]", title, message, context || "");
    return;
  }

  const webhookType = process.env.ALERT_WEBHOOK_TYPE?.toLowerCase() || "feishu";
  let payload = {};

  if (webhookType === "feishu") {
    payload = { msg_type: "text", content: { text: fullMessage } };
  } else if (webhookType === "dingtalk" || webhookType === "wxwork") {
    payload = { msgtype: "text", text: { content: fullMessage } };
  } else if (webhookType === "slack") {
    payload = { text: fullMessage };
  } else {
    payload = { message: fullMessage };
  }

  try {
    const res = await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      console.error(`[ALERT-WEBHOOK-FAILED] Webhook responded with status: ${res.status}`);
    }
  } catch (err) {
    console.error("[ALERT-WEBHOOK-FAILED] Failed to invoke webhook", err);
  }
}
