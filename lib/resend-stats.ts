import { Resend } from "resend";

export interface ResendEmailItem {
  id: string;
  to: string[];
  from: string;
  subject: string;
  createdAt: string;
  lastEvent: string;
}

export interface ResendStatsResult {
  available: boolean;
  reason?: string;
  total: number;
  truncated: boolean;
  byStatus: Record<string, number>;
  bySubject: Array<{
    subject: string;
    total: number;
    byStatus: Record<string, number>;
  }>;
  emails: ResendEmailItem[];
}

const CST_OFFSET_MS = 8 * 60 * 60 * 1000;

function toShanghaiDateString(iso: string): string {
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return "";
  return new Date(ms + CST_OFFSET_MS).toISOString().slice(0, 10);
}

/**
 * Fetch recent emails from Resend API with pagination and optional date/days filtering.
 * Uses Asia/Shanghai (UTC+8) calendar dates when `date` (YYYY-MM-DD) is provided.
 */
export async function fetchResendEmailStats(options?: {
  date?: string | null;
  days?: number | null;
  maxPages?: number;
  includeItems?: boolean;
}): Promise<ResendStatsResult> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) {
    return {
      available: false,
      reason: "RESEND_API_KEY 未配置",
      total: 0,
      truncated: false,
      byStatus: {},
      bySubject: [],
      emails: [],
    };
  }

  const resend = new Resend(apiKey);
  const maxPages = Math.min(Math.max(options?.maxPages ?? 5, 1), 10);
  const targetDate = options?.date?.trim() || null;
  const cutoffMs =
    !targetDate && options?.days && options.days > 0
      ? Date.now() - options.days * 24 * 60 * 60 * 1000
      : null;

  const collected: ResendEmailItem[] = [];
  let afterCursor: string | undefined;
  let truncated = false;

  try {
    for (let page = 0; page < maxPages; page++) {
      const res = await resend.emails.list(
        afterCursor ? { limit: 100, after: afterCursor } : { limit: 100 }
      );

      if (res.error) {
        return {
          available: false,
          reason: res.error.message || "Resend API 拒绝读取邮件列表（请检查 Key 权限）",
          total: 0,
          truncated: false,
          byStatus: {},
          bySubject: [],
          emails: [],
        };
      }

      const items = res.data?.data ?? [];
      if (items.length === 0) break;

      let reachedOlderThanWindow = false;
      for (const item of items) {
        const createdMs = Date.parse(item.created_at);
        const shanghaiDate = toShanghaiDateString(item.created_at);

        if (targetDate) {
          if (shanghaiDate === targetDate) {
            collected.push({
              id: item.id,
              to: item.to,
              from: item.from,
              subject: item.subject,
              createdAt: item.created_at,
              lastEvent: item.last_event,
            });
          } else if (shanghaiDate && shanghaiDate < targetDate) {
            reachedOlderThanWindow = true;
          }
        } else if (cutoffMs !== null) {
          if (!Number.isNaN(createdMs) && createdMs >= cutoffMs) {
            collected.push({
              id: item.id,
              to: item.to,
              from: item.from,
              subject: item.subject,
              createdAt: item.created_at,
              lastEvent: item.last_event,
            });
          } else if (!Number.isNaN(createdMs) && createdMs < cutoffMs) {
            reachedOlderThanWindow = true;
          }
        } else {
          collected.push({
            id: item.id,
            to: item.to,
            from: item.from,
            subject: item.subject,
            createdAt: item.created_at,
            lastEvent: item.last_event,
          });
        }
      }

      if (reachedOlderThanWindow || !res.data?.has_more) {
        break;
      }

      afterCursor = items[items.length - 1]?.id;
      if (page === maxPages - 1) {
        truncated = true;
      }
    }
  } catch (err) {
    return {
      available: false,
      reason: err instanceof Error ? err.message : "查询 Resend 邮件列表异常",
      total: 0,
      truncated: false,
      byStatus: {},
      bySubject: [],
      emails: [],
    };
  }

  const byStatus: Record<string, number> = {};
  const subjectMap = new Map<string, { total: number; byStatus: Record<string, number> }>();

  for (const item of collected) {
    byStatus[item.lastEvent] = (byStatus[item.lastEvent] ?? 0) + 1;

    const existing = subjectMap.get(item.subject) ?? { total: 0, byStatus: {} };
    existing.total += 1;
    existing.byStatus[item.lastEvent] = (existing.byStatus[item.lastEvent] ?? 0) + 1;
    subjectMap.set(item.subject, existing);
  }

  const bySubject = Array.from(subjectMap.entries())
    .map(([subject, stats]) => ({
      subject,
      total: stats.total,
      byStatus: stats.byStatus,
    }))
    .sort((a, b) => b.total - a.total);

  return {
    available: true,
    total: collected.length,
    truncated,
    byStatus,
    bySubject,
    emails: options?.includeItems === false ? [] : collected,
  };
}
