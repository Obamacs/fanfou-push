"use client";

import { useEffect, useState, useRef } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ArrowLeft } from "lucide-react";

interface Message {
  id: string;
  senderId: string;
  receiverId: string;
  content: string;
  createdAt: string;
  sender: {
    id: string;
    name: string;
    avatarUrl: string | null;
  };
}

interface OtherUser {
  id: string;
  name: string;
  avatarUrl: string | null;
}

export default function ChatPage() {
  const params = useParams();
  const userId = params.userId as string;

  const [otherUser, setOtherUser] = useState<OtherUser | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [messageInput, setMessageInput] = useState("");
  const [sending, setSending] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const lastTimestampRef = useRef<string | null>(null);
  const pollDelayRef = useRef(3000);

  useEffect(() => {
    let isMounted = true;
    let timerId: ReturnType<typeof setTimeout> | null = null;
    let activeController: AbortController | null = null;
    lastTimestampRef.current = null;
    pollDelayRef.current = 3000;

    const scheduleNext = () => {
      if (!isMounted || document.hidden) return;
      timerId = setTimeout(() => {
        void fetchMessages(true);
      }, pollDelayRef.current);
    };

    const fetchMessages = async (incremental = false) => {
      if (document.hidden && incremental) return;

      activeController?.abort();
      const controller = new AbortController();
      activeController = controller;

      try {
        const afterQuery =
          incremental && lastTimestampRef.current
            ? `?after=${encodeURIComponent(lastTimestampRef.current)}`
            : "";
        const res = await fetch(`/api/messages/${userId}${afterQuery}`, {
          signal: controller.signal,
        });
        const data = await res.json();

        if (!res.ok) {
          if (isMounted) {
            setError(data.error || "获取消息失败");
            pollDelayRef.current = Math.min(30000, pollDelayRef.current * 2);
          }
          return;
        }

        if (isMounted) {
          setOtherUser(data.otherUser);
          const incoming = (data.messages || []) as Message[];

          if (incoming.length > 0) {
            lastTimestampRef.current = incoming[incoming.length - 1].createdAt;
            pollDelayRef.current = 3000;
            setMessages((prev) => {
              if (!data.incremental) {
                if (
                  prev.length === incoming.length &&
                  prev[prev.length - 1]?.id === incoming[incoming.length - 1]?.id
                ) {
                  return prev;
                }
                return incoming;
              }
              const existingIds = new Set(prev.map((m) => m.id));
              const fresh = incoming.filter((m) => !existingIds.has(m.id));
              return fresh.length > 0 ? [...prev, ...fresh] : prev;
            });
          } else {
            // Back off gradually when chat is idle (3s -> 6s -> 12s -> 15s)
            pollDelayRef.current = Math.min(15000, Math.round(pollDelayRef.current * 1.5));
          }
        }
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") return;
        if (isMounted) {
          setError("网络错误，请重试");
          pollDelayRef.current = Math.min(30000, pollDelayRef.current * 2);
        }
      } finally {
        if (isMounted) {
          setLoading(false);
          scheduleNext();
        }
      }
    };

    const handleVisibilityChange = () => {
      if (!document.hidden && isMounted) {
        if (timerId) clearTimeout(timerId);
        pollDelayRef.current = 3000;
        void fetchMessages(Boolean(lastTimestampRef.current));
      } else if (document.hidden && timerId) {
        clearTimeout(timerId);
        timerId = null;
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    void fetchMessages(false);

    return () => {
      isMounted = false;
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      if (timerId) clearTimeout(timerId);
      activeController?.abort();
    };
  }, [userId]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!messageInput.trim()) {
      return;
    }

    setSending(true);

    try {
      const res = await fetch("/api/messages/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          receiverId: userId,
          content: messageInput,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        setError(data.error || "发送失败");
        return;
      }

      setMessageInput("");
      pollDelayRef.current = 3000;
      if (data.message?.createdAt) {
        lastTimestampRef.current = data.message.createdAt;
      }
      setMessages((prev) => {
        if (prev.some((m) => m.id === data.message.id)) return prev;
        return [...prev, data.message];
      });
      setTimeout(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
      }, 50);
    } catch {
      setError("网络错误，请重试");
    } finally {
      setSending(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <p className="text-[#B8A099]">加载中...</p>
      </div>
    );
  }

  if (!otherUser) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <p className="text-[#B8A099]">用户不存在</p>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto h-[calc(100vh-4rem)] flex flex-col">
      {/* Header */}
      <div className="border-b bg-white p-4 flex items-center gap-3">
        <Link href="/messages">
          <Button variant="ghost" size="icon">
            <ArrowLeft className="w-5 h-5" />
          </Button>
        </Link>
        <div className="flex items-center gap-3">
          {otherUser.avatarUrl ? (
            <Image
              src={otherUser.avatarUrl}
              alt={otherUser.name}
              width={40}
              height={40}
              unoptimized
              className="w-10 h-10 rounded-full object-cover"
            />
          ) : (
            <div className="w-10 h-10 rounded-full bg-gradient-to-br from-blue-400 to-blue-600 flex items-center justify-center text-white font-bold">
              {otherUser.name.charAt(0)}
            </div>
          )}
          <h1 className="text-lg font-semibold">{otherUser.name}</h1>
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-[#FFF5F3]">
        {messages.length === 0 ? (
          <div className="flex items-center justify-center h-full">
            <p className="text-[#B8A099]">暂无消息，开始聊天吧</p>
          </div>
        ) : (
          messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex ${
                msg.senderId === userId ? "justify-start" : "justify-end"
              }`}
            >
              <div
                className={`max-w-xs px-4 py-2 rounded-lg ${
                  msg.senderId === userId
                    ? "bg-white border border-[#F0E4E0] text-[#2D2420]"
                    : "bg-[#FF2442] text-white"
                }`}
              >
                <p className="break-words">{msg.content}</p>
                <p
                  className={`text-xs mt-1 ${
                    msg.senderId === userId
                      ? "text-[#B8A099]"
                      : "text-white/80"
                  }`}
                >
                  {new Date(msg.createdAt).toLocaleTimeString()}
                </p>
              </div>
            </div>
          ))
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Error */}
      {error && (
        <div className="p-3 bg-red-50 border-t border-red-200 text-red-700 text-sm">
          ❌ {error}
        </div>
      )}

      {/* Input */}
      <form onSubmit={handleSendMessage} className="border-t bg-white p-4">
        <div className="flex gap-2">
          <Input
            placeholder="输入消息..."
            value={messageInput}
            onChange={(e) => setMessageInput(e.target.value)}
            disabled={sending}
            autoFocus
          />
          <Button type="submit" disabled={sending || !messageInput.trim()}>
            {sending ? "发送中..." : "发送"}
          </Button>
        </div>
      </form>
    </div>
  );
}
