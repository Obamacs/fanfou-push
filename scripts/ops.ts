import fs from "node:fs";
import path from "node:path";

/**
 * Fanfou (meal-meet.com) Agent Operations CLI
 *
 * Usage:
 *   npm run ops -- health
 *   npm run ops -- summary [--days 7] [--feishu] [--no-emails]
 *   npm run ops -- emails [--date YYYY-MM-DD | --days 14] [--items]
 *   npm run ops -- events [--status UPCOMING] [--city 长沙] [--limit 50]
 *   npm run ops -- event-create --file <payload.json> [--execute]
 *   npm run ops -- event-update --id <eventId> --file <payload.json>
 *   npm run ops -- pool-generate [--cities 长沙,北京] [--execute]
 *   npm run ops -- broadcast --file <payload.json> [--execute]
 *
 * Safety:
 *   Mutating commands (event-create, pool-generate, broadcast) default to
 *   `dryRun: true` unless `--execute` is explicitly passed.
 */

function loadLocalEnv(): void {
  const envPath = path.resolve(process.cwd(), ".env");
  if (!fs.existsSync(envPath)) return;

  const content = fs.readFileSync(envPath, "utf8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eqIdx = line.indexOf("=");
    if (eqIdx <= 0) continue;

    const key = line.slice(0, eqIdx).trim();
    if (!key || process.env[key] !== undefined) continue;

    let value = line.slice(eqIdx + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    process.env[key] = value;
  }
}

function getFlagValue(args: string[], flag: string): string | undefined {
  const idx = args.indexOf(flag);
  if (idx === -1 || idx + 1 >= args.length) return undefined;
  return args[idx + 1];
}

function hasFlag(args: string[], flag: string): boolean {
  return args.includes(flag);
}

function readJsonFile(filePath: string): Record<string, unknown> {
  const resolved = path.resolve(process.cwd(), filePath);
  if (!fs.existsSync(resolved)) {
    throw new Error(`找不到 JSON 文件: ${resolved}`);
  }
  const raw = fs.readFileSync(resolved, "utf8");
  const parsed = JSON.parse(raw);
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("JSON 文件根节点必须是对象");
  }
  return parsed as Record<string, unknown>;
}

function requireOpsToken(): string {
  const token = process.env.OPS_API_KEY?.trim() || process.env.CRON_SECRET?.trim();
  if (!token) {
    throw new Error(
      "未配置 OPS_API_KEY（请在本地 .env 或环境变量中设置 OPS_API_KEY，且需与 Vercel Production 一致）"
    );
  }
  return token;
}

async function callApi(
  baseUrl: string,
  endpoint: string,
  options: {
    method?: "GET" | "POST" | "PUT";
    auth?: boolean;
    body?: Record<string, unknown>;
  } = {}
): Promise<void> {
  const method = options.method ?? "GET";
  const headers: Record<string, string> = {};

  if (options.auth !== false) {
    headers["Authorization"] = `Bearer ${requireOpsToken()}`;
  }
  if (options.body !== undefined) {
    headers["Content-Type"] = "application/json";
  }

  const url = `${baseUrl.replace(/\/+$/, "")}${endpoint}`;
  const res = await fetch(url, {
    method,
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  const text = await res.text();
  let output: unknown = text;
  try {
    output = JSON.parse(text);
  } catch {
    // Keep raw text when response is not JSON
  }

  if (typeof output === "string") {
    console.log(output);
  } else {
    console.log(JSON.stringify(output, null, 2));
  }

  if (!res.ok) {
    console.error(`[ops] Request failed: ${method} ${endpoint} -> HTTP ${res.status}`);
    process.exit(1);
  }
}

function printHelp(): void {
  console.log(`饭否运营命令行工具 (scripts/ops.ts)

用法:
  npm run ops -- <command> [options]

命令:
  health                                         检查线上 /api/health 数据库连通性
  summary [--days 7] [--feishu] [--no-emails]    拉取运营汇总（用户/活动/订单/举报/邮件）
  digest [--mode daily|weekly] [--dry-run]       触发飞书运营简报（日报/周报，支持 --dry-run 预览）
  emails [--date YYYY-MM-DD | --days 14] [--items] 查询 Resend 邮件送达统计与审计日志
  events [--status UPCOMING] [--city 长沙]       列出后台活动
  event-attendees --id <eventId>                 查看指定活动的报名者名单与手机号
  event-create --file <json> [--execute]         创建活动（默认 dryRun，加 --execute 才真正发布）
  event-update --id <eventId> --file <json>      更新活动字段或状态
  pool-generate [--cities 长沙,北京] [--execute] 生成下周四活动池（默认 dryRun）
  broadcast --file <json> [--execute]            群发邮件（默认 dryRun，加 --execute 才真正发送）

环境变量 (.env):
  OPS_API_KEY    运营接口 Bearer 密钥（必填，不含 health）
  OPS_BASE_URL   目标站点地址（默认 https://meal-meet.com）`);
}

async function main(): Promise<void> {
  loadLocalEnv();

  const [, , command, ...args] = process.argv;
  if (!command || command === "help" || command === "--help" || command === "-h") {
    printHelp();
    return;
  }

  const baseUrl =
    getFlagValue(args, "--base-url") ||
    process.env.OPS_BASE_URL?.trim() ||
    "https://meal-meet.com";

  switch (command) {
    case "health": {
      await callApi(baseUrl, "/api/health", { auth: false });
      return;
    }

    case "summary": {
      const params = new URLSearchParams();
      const days = getFlagValue(args, "--days");
      if (days) params.set("days", days);
      if (hasFlag(args, "--feishu")) params.set("notifyFeishu", "true");
      if (hasFlag(args, "--no-emails")) params.set("includeEmails", "false");
      const qs = params.toString();
      await callApi(baseUrl, `/api/admin/ops-summary${qs ? `?${qs}` : ""}`);
      return;
    }

    case "digest": {
      const params = new URLSearchParams();
      const mode = getFlagValue(args, "--mode");
      if (mode) params.set("mode", mode);
      if (hasFlag(args, "--dry-run")) params.set("dryRun", "true");
      const qs = params.toString();
      await callApi(baseUrl, `/api/cron/ops-digest${qs ? `?${qs}` : ""}`);
      return;
    }

    case "emails": {
      const params = new URLSearchParams();
      const date = getFlagValue(args, "--date");
      const days = getFlagValue(args, "--days");
      if (date) params.set("date", date);
      if (days) params.set("days", days);
      if (!hasFlag(args, "--items")) params.set("includeItems", "false");
      const qs = params.toString();
      await callApi(baseUrl, `/api/admin/broadcast-email${qs ? `?${qs}` : ""}`);
      return;
    }

    case "events": {
      const params = new URLSearchParams();
      const status = getFlagValue(args, "--status");
      const city = getFlagValue(args, "--city");
      const limit = getFlagValue(args, "--limit");
      if (status) params.set("status", status);
      if (city) params.set("city", city);
      if (limit) params.set("limit", limit);
      const qs = params.toString();
      await callApi(baseUrl, `/api/admin/events${qs ? `?${qs}` : ""}`);
      return;
    }

    case "event-attendees": {
      const id = getFlagValue(args, "--id");
      if (!id) {
        throw new Error("event-attendees 需要 --id <eventId>");
      }
      await callApi(baseUrl, `/api/admin/events/${encodeURIComponent(id)}`);
      return;
    }

    case "event-create": {
      const file = getFlagValue(args, "--file");
      if (!file) {
        throw new Error("event-create 需要 --file <payload.json>");
      }
      const payload = readJsonFile(file);
      const execute = hasFlag(args, "--execute");
      await callApi(baseUrl, "/api/admin/events/create", {
        method: "POST",
        body: { ...payload, dryRun: !execute },
      });
      return;
    }

    case "event-update": {
      const id = getFlagValue(args, "--id");
      const file = getFlagValue(args, "--file");
      if (!id || !file) {
        throw new Error("event-update 需要 --id <eventId> 和 --file <payload.json>");
      }
      const payload = readJsonFile(file);
      await callApi(baseUrl, `/api/admin/events/${encodeURIComponent(id)}/update`, {
        method: "PUT",
        body: payload,
      });
      return;
    }

    case "pool-generate": {
      const citiesRaw = getFlagValue(args, "--cities");
      const cities = citiesRaw
        ? citiesRaw
            .split(",")
            .map((c) => c.trim())
            .filter(Boolean)
        : undefined;
      const execute = hasFlag(args, "--execute");
      await callApi(baseUrl, "/api/admin/events/generate", {
        method: "POST",
        body: {
          ...(cities && cities.length > 0 ? { cities } : {}),
          dryRun: !execute,
        },
      });
      return;
    }

    case "broadcast": {
      const file = getFlagValue(args, "--file");
      if (!file) {
        throw new Error("broadcast 需要 --file <payload.json>");
      }
      const payload = readJsonFile(file);
      const execute = hasFlag(args, "--execute");
      await callApi(baseUrl, "/api/admin/broadcast-email", {
        method: "POST",
        body: { ...payload, dryRun: !execute },
      });
      return;
    }

    default:
      console.error(`未知命令: ${command}\n`);
      printHelp();
      process.exit(1);
  }
}

main().catch((err) => {
  console.error("[ops] Error:", err instanceof Error ? err.message : err);
  process.exit(1);
});
