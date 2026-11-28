import crypto from "crypto";

const DYPNS_HOST = "dypnsapi.aliyuncs.com";
const DYPNS_VERSION = "2017-05-25";
const EMPTY_SHA256 =
  "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855";

export const CHINA_PHONE_REGEX = /^1[3-9]\d{9}$/;

export function normalizePhone(raw: unknown): string {
  if (typeof raw !== "string") return "";
  return raw.replace(/[\s-]/g, "").replace(/^\+?86/, "").trim();
}

export function isValidChinaPhone(phone: string): boolean {
  return CHINA_PHONE_REGEX.test(phone);
}

export function maskPhone(phone: string | null | undefined): string {
  if (!phone) return "";
  if (phone.length === 11) {
    return `${phone.slice(0, 3)}****${phone.slice(7)}`;
  }
  return phone;
}

export function isAliyunSmsConfigured(): boolean {
  return Boolean(
    process.env.ALIYUN_ACCESS_KEY_ID &&
      process.env.ALIYUN_ACCESS_KEY_SECRET &&
      process.env.ALIYUN_SMS_SIGN_NAME &&
      process.env.ALIYUN_SMS_TEMPLATE_CODE
  );
}

function percentEncode(value: string): string {
  return encodeURIComponent(value)
    .replace(/!/g, "%21")
    .replace(/'/g, "%27")
    .replace(/\(/g, "%28")
    .replace(/\)/g, "%29")
    .replace(/\*/g, "%2A");
}

function sha256Hex(data: string): string {
  return crypto.createHash("sha256").update(data, "utf8").digest("hex");
}

function hmacSha256Hex(secret: string, data: string): string {
  return crypto.createHmac("sha256", secret).update(data, "utf8").digest("hex");
}

interface AliyunRpcResponse {
  Code?: string;
  Message?: string;
  RequestId?: string;
  Success?: boolean;
  Model?: {
    VerifyResult?: string;
    BizId?: string;
    OutId?: string;
    VerifyCode?: string;
  };
}

/**
 * Calls Aliyun PNVS (dypnsapi.aliyuncs.com) using OpenAPI V3 (ACS3-HMAC-SHA256)
 * with zero external SDK dependencies.
 */
async function callDypnsApi(
  action: "SendSmsVerifyCode" | "CheckSmsVerifyCode",
  params: Record<string, string | number | undefined>
): Promise<AliyunRpcResponse> {
  const accessKeyId = process.env.ALIYUN_ACCESS_KEY_ID?.trim();
  const accessKeySecret = process.env.ALIYUN_ACCESS_KEY_SECRET?.trim();

  if (!accessKeyId || !accessKeySecret) {
    throw new Error("阿里云短信认证环境变量未配置（ALIYUN_ACCESS_KEY_ID / ALIYUN_ACCESS_KEY_SECRET）");
  }

  const filteredEntries = Object.entries(params)
    .filter(([, v]) => v !== undefined && v !== "")
    .map(([k, v]) => [k, String(v)] as const)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));

  const canonicalQueryString = filteredEntries
    .map(([k, v]) => `${percentEncode(k)}=${percentEncode(v)}`)
    .join("&");

  const timestamp = new Date().toISOString().replace(/\.\d{3}Z$/, "Z");
  const nonce = crypto.randomBytes(16).toString("hex");

  const headersToSign: Record<string, string> = {
    host: DYPNS_HOST,
    "x-acs-action": action,
    "x-acs-content-sha256": EMPTY_SHA256,
    "x-acs-date": timestamp,
    "x-acs-signature-nonce": nonce,
    "x-acs-version": DYPNS_VERSION,
  };

  const sortedHeaderKeys = Object.keys(headersToSign).sort();
  const canonicalHeaders = sortedHeaderKeys
    .map((k) => `${k}:${headersToSign[k].trim()}\n`)
    .join("");
  const signedHeaders = sortedHeaderKeys.join(";");

  const canonicalRequest = [
    "POST",
    "/",
    canonicalQueryString,
    canonicalHeaders,
    signedHeaders,
    EMPTY_SHA256,
  ].join("\n");

  const stringToSign = `ACS3-HMAC-SHA256\n${sha256Hex(canonicalRequest)}`;
  const signature = hmacSha256Hex(accessKeySecret, stringToSign);
  const authorization = `ACS3-HMAC-SHA256 Credential=${accessKeyId},SignedHeaders=${signedHeaders},Signature=${signature}`;

  const url = `https://${DYPNS_HOST}/?${canonicalQueryString}`;

  const response = await fetch(url, {
    method: "POST",
    headers: {
      ...headersToSign,
      Authorization: authorization,
      Accept: "application/json",
    },
    cache: "no-store",
  });

  const text = await response.text();
  let data: AliyunRpcResponse;
  try {
    data = JSON.parse(text) as AliyunRpcResponse;
  } catch {
    throw new Error(`阿里云短信接口返回非 JSON 响应 (HTTP ${response.status}): ${text.slice(0, 200)}`);
  }

  if (!response.ok && !data.Code) {
    throw new Error(`阿里云短信接口请求失败 (HTTP ${response.status})`);
  }

  return data;
}

export async function sendSmsVerifyCode(phone: string): Promise<{
  ok: boolean;
  code?: string;
  message?: string;
  bizId?: string;
  requestId?: string;
}> {
  const signName = process.env.ALIYUN_SMS_SIGN_NAME?.trim();
  const templateCode = process.env.ALIYUN_SMS_TEMPLATE_CODE?.trim();
  const schemeName = process.env.ALIYUN_SMS_SCHEME_NAME?.trim();

  if (!signName || !templateCode) {
    throw new Error("阿里云短信签名或模板未配置（ALIYUN_SMS_SIGN_NAME / ALIYUN_SMS_TEMPLATE_CODE）");
  }

  const data = await callDypnsApi("SendSmsVerifyCode", {
    CountryCode: "86",
    PhoneNumber: phone,
    SignName: signName,
    TemplateCode: templateCode,
    TemplateParam: JSON.stringify({ code: "##code##", min: "5" }),
    CodeType: 1,
    CodeLength: 6,
    ValidTime: 300,
    Interval: 60,
    DuplicatePolicy: 1,
    ...(schemeName ? { SchemeName: schemeName } : {}),
  });

  const ok = data.Code === "OK";
  return {
    ok,
    code: data.Code,
    message: data.Message,
    bizId: data.Model?.BizId,
    requestId: data.RequestId,
  };
}

export async function checkSmsVerifyCode(
  phone: string,
  verifyCode: string
): Promise<{
  passed: boolean;
  code?: string;
  message?: string;
}> {
  const schemeName = process.env.ALIYUN_SMS_SCHEME_NAME?.trim();

  const data = await callDypnsApi("CheckSmsVerifyCode", {
    CountryCode: "86",
    PhoneNumber: phone,
    VerifyCode: verifyCode,
    ...(schemeName ? { SchemeName: schemeName } : {}),
  });

  const passed = data.Code === "OK" && data.Model?.VerifyResult === "PASS";
  return {
    passed,
    code: data.Code,
    message: data.Message,
  };
}
