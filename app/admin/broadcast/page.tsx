"use client";

import { useEffect, useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/toast";
import { CITIES } from "@/lib/constants";
import {
  CheckCircle2,
  Eye,
  History,
  Loader2,
  Mail,
  RefreshCw,
  Send,
  Sparkles,
  Users,
} from "lucide-react";

interface UpcomingEventOption {
  id: string;
  title: string;
  city: string;
  date: string;
}

interface DryRunResult {
  recipientCount: number;
  skippedCount: number;
  recipients: string[];
}

interface ResendHistoryResponse {
  query: { date: string | null; days: number | null };
  resend: {
    available: boolean;
    reason?: string;
    total: number;
    byStatus: Record<string, number>;
    bySubject: Array<{
      subject: string;
      total: number;
      byStatus: Record<string, number>;
    }>;
  };
  broadcastAuditLogs: Array<{
    id: string;
    createdAt: string;
    payload?: {
      subject?: string;
      sentCount?: number;
      totalRecipients?: number;
      actor?: string;
    };
  }>;
}

const TEMPLATES = [
  {
    name: "周四新局邀约",
    subject: "本周四晚长沙 6 人盲盒晚餐开放报名！🍚",
    content:
      "饭否的朋友，你好！\n\n本周四晚我们为你留了一张 6 人温暖餐桌。无需做攻略也不用尬聊，开餐前 24 小时自动揭晓神秘餐厅与接头暗号。\n\n全桌仅限 6 席，现在支持手机号短信秒速登录报名，先到先得！",
    ctaText: "立即抢占周四席位",
    ctaUrl: "https://meal-meet.com/events",
  },
  {
    name: "周三补位提醒",
    subject: "明晚饭局还差最后 2 个席位，一起来吃顿好饭吧！🍽️",
    content:
      "你好呀！\n\n本周四晚的同城 6 人盲盒晚餐已经有几位新朋友确认赴约，目前还余最后少量席位。\n\n支持 11 位手机号验证码快速登录报名，点击下方按钮立即加入本桌！",
    ctaText: "查看活动并补位报名",
    ctaUrl: "https://meal-meet.com/events",
  },
  {
    name: "手机号快捷注册引导",
    subject: "饭否全新上线手机号快捷登录，邀你参加最新活动！🍚",
    content:
      "饭否的老朋友，你好！\n\n为了让大家更顺畅地报名每一次饭局，饭否现已全新上线「11 位手机号 + 短信验证码」秒速注册登录功能，无需再翻找邮件链接。\n\n欢迎回来逛逛，报名参与本周最新一期同城 6 人盲盒晚餐！",
    ctaText: "体验手机号登录并看活动",
    ctaUrl: "https://meal-meet.com/events",
  },
];

export default function AdminBroadcastPage() {
  const { toast, confirm } = useToast();
  const [activeTab, setActiveTab] = useState<"compose" | "history">("compose");

  // Compose state
  const [subject, setSubject] = useState("");
  const [content, setContent] = useState("");
  const [ctaText, setCtaText] = useState("前往饭否查看活动并报名");
  const [ctaUrl, setCtaUrl] = useState("https://meal-meet.com/events");
  const [cityFilter, setCityFilter] = useState("");
  const [excludeEventId, setExcludeEventId] = useState("");
  const [onlyNoPhone, setOnlyNoPhone] = useState(false);
  const [onboardingFilter, setOnboardingFilter] = useState<
    "all" | "onboarded" | "not_onboarded"
  >("all");

  const [upcomingEvents, setUpcomingEvents] = useState<UpcomingEventOption[]>([]);
  const [dryRunResult, setDryRunResult] = useState<DryRunResult | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [lastSendSummary, setLastSendSummary] = useState<{
    sentCount: number;
    totalRecipients: number;
    skippedCount: number;
    errorCount: number;
  } | null>(null);

  // History state
  const [historyDate, setHistoryDate] = useState("");
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyData, setHistoryData] = useState<ResendHistoryResponse | null>(
    null
  );

  useEffect(() => {
    fetch("/api/admin/events?status=UPCOMING&limit=20")
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data?.events)) {
          setUpcomingEvents(data.events);
        }
      })
      .catch(() => {});
  }, []);

  const loadHistory = async (dateOverride?: string) => {
    setHistoryLoading(true);
    try {
      const targetDate = dateOverride !== undefined ? dateOverride : historyDate;
      const qs = targetDate
        ? `?date=${encodeURIComponent(targetDate)}&includeItems=false`
        : "?days=14&includeItems=false";
      const res = await fetch(`/api/admin/broadcast-email${qs}`);
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "拉取邮件统计失败");
        return;
      }
      setHistoryData(data);
    } catch {
      toast.error("网络错误，请重试");
    } finally {
      setHistoryLoading(false);
    }
  };

  const handleOpenHistoryTab = () => {
    setActiveTab("history");
    if (!historyData && !historyLoading) {
      void loadHistory();
    }
  };

  const buildPayload = (dryRun: boolean) => {
    const paragraphs = content
      .split(/\n+/)
      .map((line) => line.trim())
      .filter(Boolean);

    const filter: Record<string, unknown> = {};
    if (cityFilter) filter.city = cityFilter;
    if (excludeEventId) filter.excludeEventId = excludeEventId;
    if (onlyNoPhone) filter.onlyNoPhone = true;
    if (onboardingFilter === "onboarded") filter.onlyOnboarded = true;
    if (onboardingFilter === "not_onboarded") filter.onlyNotOnboarded = true;

    return {
      subject: subject.trim(),
      paragraphs,
      ctaText: ctaText.trim() || "前往饭否查看活动并报名",
      ctaUrl: ctaUrl.trim() || "https://meal-meet.com/events",
      filter,
      dryRun,
    };
  };

  const handleDryRun = async () => {
    if (!subject.trim() || !content.trim()) {
      toast.error("请先填写邮件主题和正文内容");
      return;
    }

    setPreviewLoading(true);
    setLastSendSummary(null);
    try {
      const res = await fetch("/api/admin/broadcast-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(buildPayload(true)),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "预检失败");
        return;
      }
      setDryRunResult({
        recipientCount: data.recipientCount ?? 0,
        skippedCount: data.skippedCount ?? 0,
        recipients: Array.isArray(data.recipients) ? data.recipients : [],
      });
      toast.success(`预检完成：预计发送给 ${data.recipientCount} 位用户`);
    } catch {
      toast.error("网络异常，请稍后重试");
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleExecuteSend = async () => {
    if (!dryRunResult || dryRunResult.recipientCount === 0) {
      toast.error("请先执行预检并确保收件人数大于 0");
      return;
    }

    const ok = await confirm(
      `确认向 ${dryRunResult.recipientCount} 位注册用户正式发送主题为「${subject.trim()}」的邮件吗？发送后不可撤回。`,
      "确认正式群发"
    );
    if (!ok) return;

    setSending(true);
    try {
      const res = await fetch("/api/admin/broadcast-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(buildPayload(false)),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "发送失败");
        return;
      }
      setLastSendSummary({
        sentCount: data.sentCount ?? 0,
        totalRecipients: data.totalRecipients ?? 0,
        skippedCount: data.skippedCount ?? 0,
        errorCount: Array.isArray(data.errors) ? data.errors.length : 0,
      });
      setDryRunResult(null);
      toast.success(`已成功发送 ${data.sentCount} 封邮件！`);
    } catch {
      toast.error("网络错误，请检查发送历史确认结果");
    } finally {
      setSending(false);
    }
  };

  const applyTemplate = (tpl: (typeof TEMPLATES)[number]) => {
    setSubject(tpl.subject);
    setContent(tpl.content);
    setCtaText(tpl.ctaText);
    setCtaUrl(
      upcomingEvents[0]
        ? `https://meal-meet.com/events/${upcomingEvents[0].id}`
        : tpl.ctaUrl
    );
    setDryRunResult(null);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="mb-2 inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs font-semibold text-[#ff7b73]">
            <Mail className="h-3.5 w-3.5" />
            Cloud Broadcast
          </div>
          <h1 className="text-2xl font-bold text-white sm:text-3xl">
            群发邮件与投递统计
          </h1>
          <p className="mt-1 text-xs text-[#B8A099] sm:text-sm">
            手机或电脑随时定向触达注册用户，强制先预检收件人再正式发送。
          </p>
        </div>

        <div className="inline-flex rounded-full border border-[#2D1E1A] bg-[#1A1311] p-1">
          <button
            type="button"
            onClick={() => setActiveTab("compose")}
            className={
              activeTab === "compose"
                ? "rounded-full bg-[#FF2442] px-4 py-1.5 text-xs font-semibold text-white"
                : "rounded-full px-4 py-1.5 text-xs font-medium text-[#B8A099] hover:text-white"
            }
          >
            撰写与群发
          </button>
          <button
            type="button"
            onClick={handleOpenHistoryTab}
            className={
              activeTab === "history"
                ? "inline-flex items-center gap-1.5 rounded-full bg-[#FF2442] px-4 py-1.5 text-xs font-semibold text-white"
                : "inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-medium text-[#B8A099] hover:text-white"
            }
          >
            <History className="h-3.5 w-3.5" />
            投递统计
          </button>
        </div>
      </div>

      {activeTab === "compose" ? (
        <div className="grid gap-6 lg:grid-cols-[1.25fr_0.75fr]">
          {/* Left: Form */}
          <Card className="space-y-5 rounded-2xl border-[#2D1E1A] bg-[#1A1311] p-5 text-white sm:p-6">
            <div>
              <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-[#B8A099]">
                <Sparkles className="h-3.5 w-3.5 text-[#FF2442]" />
                一键套用常用模板
              </p>
              <div className="flex flex-wrap gap-2">
                {TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.name}
                    type="button"
                    onClick={() => applyTemplate(tpl)}
                    className="rounded-full border border-[#3a2722] bg-[#241918] px-3 py-1.5 text-xs font-medium text-[#e8d6d0] transition hover:border-[#FF2442]/60 hover:text-white active:scale-95"
                  >
                    {tpl.name}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-semibold text-[#d7c4bd]">
                邮件主题 *
              </label>
              <Input
                value={subject}
                onChange={(e) => {
                  setSubject(e.target.value);
                  setDryRunResult(null);
                }}
                placeholder="例如：本周四晚长沙 6 人盲盒晚餐开放报名！🍚"
                className="border-[#2D1E1A] bg-[#241918] text-white placeholder:text-[#7a6660]"
              />
            </div>

            <div className="space-y-2">
              <label className="text-xs font-semibold text-[#d7c4bd]">
                邮件正文 *（换行自动分段）
              </label>
              <Textarea
                rows={7}
                value={content}
                onChange={(e) => {
                  setContent(e.target.value);
                  setDryRunResult(null);
                }}
                placeholder="输入邮件正文内容，每段之间换行..."
                className="border-[#2D1E1A] bg-[#241918] text-white placeholder:text-[#7a6660]"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <label className="text-xs font-semibold text-[#d7c4bd]">
                  按钮文案
                </label>
                <Input
                  value={ctaText}
                  onChange={(e) => setCtaText(e.target.value)}
                  className="border-[#2D1E1A] bg-[#241918] text-white"
                />
              </div>
              <div className="space-y-2">
                <label className="text-xs font-semibold text-[#d7c4bd]">
                  按钮跳转链接（https://）
                </label>
                <Input
                  value={ctaUrl}
                  onChange={(e) => setCtaUrl(e.target.value)}
                  className="border-[#2D1E1A] bg-[#241918] text-white"
                />
              </div>
            </div>

            {upcomingEvents.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="text-[#9c847d]">快速填入活动链接：</span>
                {upcomingEvents.slice(0, 3).map((ev) => (
                  <button
                    key={ev.id}
                    type="button"
                    onClick={() =>
                      setCtaUrl(`https://meal-meet.com/events/${ev.id}`)
                    }
                    className="rounded-full border border-[#3a2722] bg-[#241918] px-2.5 py-1 text-[11px] text-[#ff8b72] hover:border-[#FF2442]"
                  >
                    [{ev.city}] {ev.title.slice(0, 14)}
                  </button>
                ))}
              </div>
            )}

            {/* Audience Filters */}
            <div className="space-y-3 rounded-xl border border-[#2D1E1A] bg-[#140E0C] p-4">
              <p className="flex items-center gap-1.5 text-xs font-semibold text-white">
                <Users className="h-3.5 w-3.5 text-[#FF2442]" />
                目标人群筛选（默认全量有效注册用户）
              </p>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="text-[11px] text-[#9c847d]">按城市筛选</label>
                  <select
                    value={cityFilter}
                    onChange={(e) => {
                      setCityFilter(e.target.value);
                      setDryRunResult(null);
                    }}
                    className="w-full rounded-lg border border-[#2D1E1A] bg-[#241918] px-3 py-2 text-sm text-white"
                  >
                    <option value="">全部城市（含未填城市用户）</option>
                    {CITIES.map((c) => (
                      <option key={c} value={c}>
                        仅 {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] text-[#9c847d]">
                    排除已报名某活动的用户
                  </label>
                  <select
                    value={excludeEventId}
                    onChange={(e) => {
                      setExcludeEventId(e.target.value);
                      setDryRunResult(null);
                    }}
                    className="w-full rounded-lg border border-[#2D1E1A] bg-[#241918] px-3 py-2 text-sm text-white"
                  >
                    <option value="">不排除</option>
                    {upcomingEvents.map((ev) => (
                      <option key={ev.id} value={ev.id}>
                        排除已报名：[{ev.city}] {ev.title}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-[#d7c4bd]">
                <label className="inline-flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={onlyNoPhone}
                    onChange={(e) => {
                      setOnlyNoPhone(e.target.checked);
                      setDryRunResult(null);
                    }}
                    className="h-4 w-4 accent-[#FF2442]"
                  />
                  仅未绑定手机号用户
                </label>

                <select
                  value={onboardingFilter}
                  onChange={(e) => {
                    setOnboardingFilter(
                      e.target.value as "all" | "onboarded" | "not_onboarded"
                    );
                    setDryRunResult(null);
                  }}
                  className="rounded-lg border border-[#2D1E1A] bg-[#241918] px-2.5 py-1.5 text-xs text-white"
                >
                  <option value="all">引导状态：全部</option>
                  <option value="onboarded">仅已完成资料引导</option>
                  <option value="not_onboarded">仅未完成资料引导</option>
                </select>
              </div>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row">
              <Button
                type="button"
                onClick={handleDryRun}
                disabled={previewLoading || sending}
                className="flex-1 rounded-full bg-white text-[#1A1311] hover:bg-[#f2e7e1]"
              >
                {previewLoading ? (
                  <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                ) : (
                  <Eye className="mr-1.5 h-4 w-4" />
                )}
                第一步：预检收件人
              </Button>

              <Button
                type="button"
                onClick={handleExecuteSend}
                disabled={!dryRunResult || dryRunResult.recipientCount === 0 || sending}
                className="flex-1 rounded-full bg-[#FF2442] text-white hover:bg-[#e11c38] disabled:opacity-45"
              >
                {sending ? (
                  <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                ) : (
                  <Send className="mr-1.5 h-4 w-4" />
                )}
                {dryRunResult
                  ? `第二步：确认群发 (${dryRunResult.recipientCount}人)`
                  : "请先完成预检"}
              </Button>
            </div>
          </Card>

          {/* Right: Dry-Run Preview & Send Result */}
          <div className="space-y-4">
            {lastSendSummary && (
              <Card className="rounded-2xl border-emerald-500/30 bg-emerald-500/10 p-5 text-emerald-100">
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" />
                  <div className="text-sm">
                    <p className="font-semibold">群发已完成！</p>
                    <p className="mt-1 text-xs text-emerald-200/85">
                      成功发送 {lastSendSummary.sentCount} /{" "}
                      {lastSendSummary.totalRecipients} 封（自动跳过{" "}
                      {lastSendSummary.skippedCount}，失败{" "}
                      {lastSendSummary.errorCount}）
                    </p>
                  </div>
                </div>
              </Card>
            )}

            <Card className="rounded-2xl border-[#2D1E1A] bg-[#1A1311] p-5 text-white">
              <h2 className="text-sm font-semibold text-white">
                收件人预检结果
              </h2>
              {dryRunResult ? (
                <div className="mt-4 space-y-4">
                  <div className="grid grid-cols-2 gap-3">
                    <div className="rounded-xl bg-[#241918] p-3 text-center">
                      <p className="text-2xl font-bold text-[#FF2442]">
                        {dryRunResult.recipientCount}
                      </p>
                      <p className="mt-0.5 text-[11px] text-[#B8A099]">
                        预计送达人数
                      </p>
                    </div>
                    <div className="rounded-xl bg-[#241918] p-3 text-center">
                      <p className="text-2xl font-bold text-white">
                        {dryRunResult.skippedCount}
                      </p>
                      <p className="mt-0.5 text-[11px] text-[#B8A099]">
                        跳过测试/无效账号
                      </p>
                    </div>
                  </div>

                  <div>
                    <p className="mb-2 text-xs text-[#9c847d]">
                      收件邮箱预览（最多展示前 20 个）：
                    </p>
                    <div className="max-h-56 space-y-1 overflow-y-auto rounded-xl bg-[#140E0C] p-3 text-xs text-[#d7c4bd]">
                      {dryRunResult.recipients.slice(0, 20).map((email) => (
                        <div key={email} className="truncate font-mono">
                          {email}
                        </div>
                      ))}
                      {dryRunResult.recipients.length > 20 && (
                        <p className="pt-1 text-[#9c847d]">
                          ... 另有 {dryRunResult.recipients.length - 20} 位收件人
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              ) : (
                <p className="mt-3 text-xs leading-6 text-[#9c847d]">
                  填写主题与正文后，点击「第一步：预检收件人」，即可在此查看精准收件人数与邮箱列表，确认无误后再正式发送。
                </p>
              )}
            </Card>
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          <Card className="flex flex-col gap-3 rounded-2xl border-[#2D1E1A] bg-[#1A1311] p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-1 items-center gap-2">
              <Input
                type="date"
                value={historyDate}
                onChange={(e) => setHistoryDate(e.target.value)}
                className="max-w-[200px] border-[#2D1E1A] bg-[#241918] text-white"
              />
              <Button
                type="button"
                size="sm"
                onClick={() => void loadHistory(historyDate)}
                disabled={historyLoading}
                className="bg-[#FF2442] text-white hover:bg-[#e11c38]"
              >
                {historyLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  "按日期查询"
                )}
              </Button>
              {historyDate && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setHistoryDate("");
                    void loadHistory("");
                  }}
                  className="text-[#B8A099] hover:text-white"
                >
                  查近14天
                </Button>
              )}
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => void loadHistory()}
              disabled={historyLoading}
              className="border-[#3a2722] bg-[#241918] text-white hover:bg-[#2f201e]"
            >
              <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
              刷新
            </Button>
          </Card>

          {historyLoading && !historyData ? (
            <div className="py-12 text-center text-sm text-[#B8A099]">
              正在拉取 Resend 投递数据...
            </div>
          ) : historyData ? (
            <div className="grid gap-5 lg:grid-cols-2">
              <Card className="rounded-2xl border-[#2D1E1A] bg-[#1A1311] p-5 text-white">
                <h2 className="text-base font-semibold">
                  Resend 真实投递汇总（
                  {historyData.query.date
                    ? historyData.query.date
                    : `近 ${historyData.query.days ?? 14} 天`}
                  ）
                </h2>
                {historyData.resend.available ? (
                  <div className="mt-4 space-y-4">
                    <div className="flex flex-wrap gap-2">
                      <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-semibold">
                        总计 {historyData.resend.total} 封
                      </span>
                      {Object.entries(historyData.resend.byStatus).map(
                        ([status, count]) => (
                          <span
                            key={status}
                            className={
                              status === "delivered"
                                ? "rounded-full bg-emerald-500/20 px-3 py-1 text-xs font-semibold text-emerald-300"
                                : status === "bounced" || status === "failed"
                                  ? "rounded-full bg-red-500/20 px-3 py-1 text-xs font-semibold text-red-300"
                                  : "rounded-full bg-white/10 px-3 py-1 text-xs text-[#d7c4bd]"
                            }
                          >
                            {status}: {count}
                          </span>
                        )
                      )}
                    </div>

                    <div className="space-y-2.5">
                      {historyData.resend.bySubject.length === 0 ? (
                        <p className="text-xs text-[#9c847d]">该时间段内无发送记录。</p>
                      ) : (
                        historyData.resend.bySubject.map((item) => (
                          <div
                            key={item.subject}
                            className="rounded-xl bg-[#241918] p-3.5"
                          >
                            <p className="text-sm font-medium text-white">
                              {item.subject}
                            </p>
                            <div className="mt-1.5 flex flex-wrap gap-2 text-xs text-[#B8A099]">
                              <span>共 {item.total} 封</span>
                              {Object.entries(item.byStatus).map(([k, v]) => (
                                <span key={k}>
                                  · {k}: {v}
                                </span>
                              ))}
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                ) : (
                  <p className="mt-3 text-xs text-amber-300">
                    {historyData.resend.reason || "暂无法读取 Resend 统计"}
                  </p>
                )}
              </Card>

              <Card className="rounded-2xl border-[#2D1E1A] bg-[#1A1311] p-5 text-white">
                <h2 className="text-base font-semibold">群发操作审计记录</h2>
                <div className="mt-4 space-y-2.5">
                  {historyData.broadcastAuditLogs.length === 0 ? (
                    <p className="text-xs text-[#9c847d]">暂无群发审计记录。</p>
                  ) : (
                    historyData.broadcastAuditLogs.map((log) => (
                      <div
                        key={log.id}
                        className="rounded-xl bg-[#241918] p-3.5 text-xs"
                      >
                        <p className="font-medium text-white">
                          {log.payload?.subject || "群发邮件"}
                        </p>
                        <p className="mt-1 text-[#B8A099]">
                          发送 {log.payload?.sentCount ?? 0} /{" "}
                          {log.payload?.totalRecipients ?? 0} 封 · 来源：
                          {log.payload?.actor || "admin"} ·{" "}
                          {new Date(log.createdAt).toLocaleString("zh-CN", {
                            timeZone: "Asia/Shanghai",
                          })}
                        </p>
                      </div>
                    ))
                  )}
                </div>
              </Card>
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}
