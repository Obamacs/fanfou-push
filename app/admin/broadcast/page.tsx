"use client";

import { useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

type Preview = { recipientCount: number; skippedCount: number };

export default function AdminBroadcastPage() {
  const [subject, setSubject] = useState("饭否重新上线，欢迎报名最新活动");
  const [content, setContent] = useState(
    "欢迎使用短信注册功能！《饭否》网站重新上线，期待大家报名参加最新的活动！"
  );
  const [preview, setPreview] = useState<Preview | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const callBroadcast = async (dryRun: boolean) => {
    const response = await fetch("/api/admin/broadcast-email", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ subject, content, dryRun }),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "邮件操作失败");
    return data;
  };

  const handlePreview = async () => {
    setBusy(true);
    setError("");
    setNotice("");
    setConfirmed(false);
    try {
      const data = await callBroadcast(true);
      setPreview({ recipientCount: data.recipientCount, skippedCount: data.skippedCount });
    } catch (err) {
      setError(err instanceof Error ? err.message : "预览失败");
    } finally {
      setBusy(false);
    }
  };

  const handleSend = async () => {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      // Refresh the audience immediately before sending so the count is current.
      const current = await callBroadcast(true);
      if (current.recipientCount !== preview?.recipientCount) {
        setPreview({ recipientCount: current.recipientCount, skippedCount: current.skippedCount });
        setConfirmed(false);
        setError("收件人数发生变化，请重新确认后再发送。邮件尚未发送。");
        return;
      }
      const result = await callBroadcast(false);
      setNotice(`发送完成：已提交 ${result.sentCount} / ${result.totalRecipients} 位收件人。`);
      setPreview(null);
      setConfirmed(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "发送失败");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-3xl font-semibold text-white">邮件群发</h1>
        <p className="mt-2 text-sm text-[#b8a099]">发送给活跃、未封禁且已登记邮箱的用户。仅通过短信注册且没有邮箱的用户无法收到邮件。</p>
      </div>

      <Card className="space-y-5 border-white/10 bg-white/[0.06] p-6 shadow-none">
        <label className="block space-y-2 text-sm text-white">
          <span>邮件主题</span>
          <Input value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={160} />
        </label>
        <label className="block space-y-2 text-sm text-white">
          <span>邮件正文</span>
          <Textarea value={content} onChange={(e) => setContent(e.target.value)} rows={7} maxLength={5000} />
        </label>

        <div className="flex flex-wrap items-center gap-3">
          <Button type="button" variant="outline" disabled={busy || !subject.trim() || !content.trim()} onClick={handlePreview}>
            {busy ? "处理中…" : "预览收件人数"}
          </Button>
          {preview && <span className="text-sm text-[#e8d7d1]">将发送给 {preview.recipientCount} 人；跳过 {preview.skippedCount} 个重复或测试地址。</span>}
        </div>

        {preview && (
          <div className="space-y-4 rounded-lg border border-white/10 bg-black/20 p-4">
            <label className="flex items-start gap-3 text-sm leading-6 text-[#e8d7d1]">
              <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} className="mt-1 accent-[#ff2442]" />
              <span>我确认将上述主题和正文发送给 {preview.recipientCount} 位符合条件的注册用户。</span>
            </label>
            <Button type="button" disabled={busy || !confirmed || preview.recipientCount === 0} onClick={handleSend}>
              {busy ? "发送中…" : "确认并发送邮件"}
            </Button>
          </div>
        )}

        {notice && <p role="status" className="text-sm text-green-300">{notice}</p>}
        {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
      </Card>
    </div>
  );
}
