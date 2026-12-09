"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowUp,
  MessageCircle,
  RotateCcw,
  X,
} from "lucide-react";
import {
  AI_BOT_FULL_TITLE,
  AI_BOT_NAME,
  AI_BOT_SHORT_TAB,
  AI_BOT_WELCOME,
  AI_STARTER_QUESTIONS,
} from "@/lib/ai-persona";

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
}

const WELCOME_MESSAGE: ChatMessage = {
  id: "welcome",
  role: "assistant",
  content: AI_BOT_WELCOME,
};

interface AiConciergeProps {
  mode: "inline" | "floating";
}

export function AiConcierge({ mode }: AiConciergeProps) {
  const [open, setOpen] = useState(mode === "inline");
  const [messages, setMessages] = useState<ChatMessage[]>([WELCOME_MESSAGE]);
  const [input, setInput] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  const [modelBadge, setModelBadge] = useState("DeepSeek V4.1 Flash");
  const [error, setError] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages, isStreaming, open]);

  // Prevent background page scroll when mobile bottom sheet is open
  useEffect(() => {
    if (mode !== "floating" || !open) return;
    const isMobile = window.matchMedia("(max-width: 767px)").matches;
    if (!isMobile) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [mode, open]);

  const sendQuestion = useCallback(
    async (rawText: string) => {
      const text = rawText.trim();
      if (!text || isStreaming) return;

      setError(null);
      const userMsg: ChatMessage = {
        id: `u-${Date.now()}`,
        role: "user",
        content: text,
      };
      const assistantId = `a-${Date.now() + 1}`;
      const nextHistory = [
        ...messages.filter((m) => m.id !== "welcome"),
        userMsg,
      ];

      setMessages((prev) => [
        ...prev,
        userMsg,
        { id: assistantId, role: "assistant", content: "" },
      ]);
      setInput("");
      setIsStreaming(true);

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      try {
        const res = await fetch("/api/ai/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            messages: nextHistory.slice(-8).map((m) => ({
              role: m.role,
              content: m.content,
            })),
          }),
          signal: controller.signal,
        });

        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          throw new Error(errData.error || "暂时无法连接顾问，请稍后再试");
        }

        if (!res.body) {
          throw new Error("未收到流式响应");
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          const chunks = buffer.split("\n\n");
          buffer = chunks.pop() ?? "";

          for (const chunk of chunks) {
            const line = chunk
              .split("\n")
              .find((l) => l.trim().startsWith("data:"));
            if (!line) continue;
            const payloadStr = line.trim().slice(5).trim();
            if (!payloadStr) continue;

            try {
              const evt = JSON.parse(payloadStr) as {
                type?: string;
                content?: string;
                model?: string;
                mode?: string;
              };
              if (evt.type === "meta" && evt.model) {
                setModelBadge(
                  evt.mode === "deepseek"
                    ? "DeepSeek V4.1 Flash · 实时站内数据"
                    : "饭否站内知识库 · 实时同步"
                );
              } else if (evt.type === "delta" && evt.content) {
                setMessages((prev) =>
                  prev.map((m) =>
                    m.id === assistantId
                      ? { ...m, content: m.content + evt.content }
                      : m
                  )
                );
              }
            } catch {
              // Ignore malformed SSE chunk
            }
          }
        }
      } catch (err) {
        if ((err as Error)?.name === "AbortError") return;
        const msg = err instanceof Error ? err.message : "请求失败，请稍后重试";
        setError(msg);
        setMessages((prev) => prev.filter((m) => m.id !== assistantId));
      } finally {
        setIsStreaming(false);
      }
    },
    [isStreaming, messages]
  );

  useEffect(() => {
    if (mode !== "floating") return;
    const handler = (event: Event) => {
      const custom = event as CustomEvent<{ question?: string }>;
      setOpen(true);
      const q = custom.detail?.question?.trim();
      if (q) {
        void sendQuestion(q);
      }
    };
    window.addEventListener("fanfou:ask-ai", handler);
    return () => window.removeEventListener("fanfou:ask-ai", handler);
  }, [mode, sendQuestion]);

  const handleReset = () => {
    abortRef.current?.abort();
    setIsStreaming(false);
    setError(null);
    setMessages([WELCOME_MESSAGE]);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void sendQuestion(input);
  };

  const renderPanel = (isSheet: boolean) => (
    <div
      className={
        mode === "inline"
          ? "flex h-[500px] flex-col overflow-hidden rounded-[24px] border border-[#e7d8d0] bg-white shadow-[0_24px_64px_rgba(38,24,20,0.09)] md:h-[540px]"
          : isSheet
            ? "flex h-[82dvh] w-full flex-col overflow-hidden rounded-t-[28px] border-t border-[#e7d8d0] bg-white shadow-[0_-24px_70px_rgba(24,17,15,0.34)]"
            : "flex h-[520px] w-[390px] flex-col overflow-hidden rounded-2xl border border-[#e7d8d0] bg-white shadow-[0_28px_80px_rgba(24,17,15,0.28)]"
      }
    >
      {/* Header */}
      <div className="border-b border-[#f0e4dd] bg-[#18110f] px-5 pb-4 pt-3 text-white">
        {isSheet && (
          <div className="mb-3 flex justify-center">
            <span className="h-1 w-10 rounded-full bg-white/25" />
          </div>
        )}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-[#ff2442] to-[#ff7a59] font-editorial text-sm font-semibold text-white shadow-sm">
              晚
            </div>
            <div>
              <p className="text-sm font-semibold tracking-wide text-white">
                {AI_BOT_FULL_TITLE}
              </p>
              <p className="mt-0.5 flex items-center gap-1.5 text-[11px] text-[#cbb8b0]">
                <span className="inline-block h-1.5 w-1.5 rounded-full bg-emerald-400" />
                {modelBadge}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={handleReset}
              title="重置对话"
              className="rounded-full p-2 text-[#cbb8b0] transition hover:bg-white/10 hover:text-white active:scale-95"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
            {mode === "floating" && (
              <button
                type="button"
                onClick={() => setOpen(false)}
                title="收起顾问"
                className="rounded-full p-2 text-[#cbb8b0] transition hover:bg-white/10 hover:text-white active:scale-95"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Messages */}
      <div
        ref={scrollRef}
        className="flex-1 space-y-4 overflow-y-auto bg-[#fbf7f4] px-4 py-5"
      >
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}
          >
            <div
              className={
                msg.role === "user"
                  ? "max-w-[82%] rounded-2xl rounded-br-sm bg-[#1f1715] px-4 py-2.5 text-sm leading-6 text-white shadow-sm"
                  : "max-w-[88%] whitespace-pre-line rounded-2xl rounded-bl-sm border border-[#ece0d9] bg-white px-4 py-3 text-sm leading-6 text-[#2a1f1c] shadow-[0_2px_10px_rgba(38,24,20,0.04)]"
              }
            >
              {msg.content || (
                <span className="inline-flex items-center gap-1 text-[#9d8580]">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#ff2442]" />
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#ff5b76] [animation-delay:150ms]" />
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#ff7a59] [animation-delay:300ms]" />
                </span>
              )}
            </div>
          </div>
        ))}

        {messages.length <= 1 && (
          <div className="pt-1">
            <p className="mb-2 text-[11px] font-medium uppercase tracking-wider text-[#9d8580]">
              猜你想问
            </p>
            <div className="flex flex-wrap gap-2">
              {AI_STARTER_QUESTIONS.map((q) => (
                <button
                  key={q}
                  type="button"
                  disabled={isStreaming}
                  onClick={() => void sendQuestion(q)}
                  className="rounded-full border border-[#e7d8d0] bg-white px-3.5 py-2 text-left text-xs text-[#4b3a35] transition hover:border-[#ff2442]/50 hover:bg-[#fff5f3] hover:text-[#ff2442] active:scale-95 disabled:opacity-50"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        )}

        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
            {error}
          </div>
        )}
      </div>

      {/* Input */}
      <form
        onSubmit={handleSubmit}
        className={`border-t border-[#efe2db] bg-white p-3 ${isSheet ? "safe-area-bottom" : ""}`}
      >
        <div className="flex items-center gap-2 rounded-full border border-[#e7d8d0] bg-[#fbf7f4] py-1.5 pl-4 pr-1.5 focus-within:border-[#ff2442]/60 focus-within:bg-white">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={`问问${AI_BOT_NAME}：怎么报名、押金退不退、餐费 AA、女生安全…`}
            maxLength={500}
            disabled={isStreaming}
            className="flex-1 bg-transparent text-base text-[#271f1d] placeholder:text-[#a8928b] focus:outline-none md:text-sm"
          />
          <button
            type="submit"
            disabled={isStreaming || !input.trim()}
            aria-label="发送提问"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#ff2442] text-white transition hover:bg-[#e11c38] active:scale-95 disabled:bg-[#d9cbc5] disabled:text-white/80 md:h-8 md:w-8"
          >
            <ArrowUp className="h-4 w-4" />
          </button>
        </div>
        <div className="mt-2 flex items-center justify-between px-2 text-[11px] text-[#9d8580]">
          <span>回答基于饭否实时站点与活动数据</span>
          <Link
            href="/register"
            onClick={() => mode === "floating" && setOpen(false)}
            className="font-medium text-[#ff2442] hover:underline"
          >
            手机号快捷加入 →
          </Link>
        </div>
      </form>
    </div>
  );

  if (mode === "inline") {
    return renderPanel(false);
  }

  return (
    <>
      {/* Mobile / iPhone Native Bottom Sheet Overlay */}
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-end bg-black/45 backdrop-blur-[2px] md:hidden"
          onClick={() => setOpen(false)}
        >
          <div
            className="w-full animate-slide-in"
            onClick={(e) => e.stopPropagation()}
          >
            {renderPanel(true)}
          </div>
        </div>
      )}

      {/* Desktop Floating Concierge Pill & Drawer */}
      <div className="fixed bottom-5 right-5 z-50 hidden flex-col items-end gap-3 md:flex">
        {open && <div className="animate-scale-up">{renderPanel(false)}</div>}
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="group inline-flex items-center gap-2.5 rounded-full border border-[#3a2a25] bg-[#18110f] px-4 py-3 text-sm font-medium text-white shadow-[0_14px_40px_rgba(24,17,15,0.32)] transition hover:-translate-y-0.5 hover:bg-[#271b18]"
        >
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-gradient-to-br from-[#ff2442] to-[#ff7a59]">
            {open ? (
              <X className="h-3.5 w-3.5 text-white" />
            ) : (
              <MessageCircle className="h-3.5 w-3.5 text-white" />
            )}
          </span>
          <span>{open ? `收起${AI_BOT_NAME}` : `${AI_BOT_SHORT_TAB} · AI 主理`}</span>
        </button>
      </div>
    </>
  );
}
