"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { useToast } from "@/components/ui/toast";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { CalendarDays, Loader2, Phone, Users } from "lucide-react";

interface EventItem {
  id: string;
  title: string;
  city: string;
  type: string;
  status: string;
  date: string;
  maxAttendees?: number;
  createdAt: string;
  creator: { name: string; email: string | null };
  _count: { attendances: number };
}

interface AttendeeDetail {
  userId: string;
  name: string;
  phone: string | null;
  email: string | null;
  city: string | null;
  gender: string | null;
  ageGroup: string | null;
  attendanceStatus: string;
  joinedAt: string;
  orderCode: string | null;
  orderStatus: string | null;
  amount: number | null;
  refundRealName: string | null;
}

function getStatusBadge(status: string) {
  switch (status) {
    case "UPCOMING":
      return { cls: "bg-[#FF2442]/20 text-[#FF4D63]", label: "即将开始" };
    case "ONGOING":
      return { cls: "bg-[#FF6B35]/20 text-[#FF8C69]", label: "进行中" };
    case "COMPLETED":
      return { cls: "bg-[#2D1E1A] text-[#B8A099]", label: "已完成" };
    default:
      return { cls: "bg-red-500/20 text-[#FF4D63]", label: "已取消" };
  }
}

export default function EventsPage() {
  const { toast, confirm } = useToast();
  const [events, setEvents] = useState<EventItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [filterStatus, setFilterStatus] = useState("all");

  // Attendee & phone drawer modal
  const [rosterOpen, setRosterOpen] = useState(false);
  const [rosterLoading, setRosterLoading] = useState(false);
  const [rosterEventTitle, setRosterEventTitle] = useState("");
  const [rosterAttendees, setRosterAttendees] = useState<AttendeeDetail[]>([]);

  useEffect(() => {
    let isMounted = true;

    const fetchEvents = async () => {
      try {
        const res = await fetch("/api/admin/events");
        const data = await res.json();
        if (res.ok && isMounted) {
          setEvents(data.events);
        }
      } catch (err) {
        console.error("Failed to fetch events:", err);
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    void fetchEvents();

    return () => {
      isMounted = false;
    };
  }, []);

  const handleOpenRoster = async (ev: EventItem) => {
    setRosterEventTitle(ev.title);
    setRosterAttendees([]);
    setRosterOpen(true);
    setRosterLoading(true);
    try {
      const res = await fetch(`/api/admin/events/${ev.id}`);
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "获取报名名单失败");
        return;
      }
      setRosterAttendees(Array.isArray(data.attendees) ? data.attendees : []);
    } catch {
      toast.error("网络异常，获取报名名单失败");
    } finally {
      setRosterLoading(false);
    }
  };

  const handleDeleteEvent = async (eventId: string) => {
    const isConfirmed = await confirm("确定要删除这个活动吗？", "提示");
    if (!isConfirmed) return;

    try {
      const res = await fetch(`/api/admin/events/${eventId}`, {
        method: "DELETE",
      });

      if (res.ok) {
        setEvents(events.filter((e) => e.id !== eventId));
        toast.success("活动已删除");
      } else {
        toast.error("删除失败");
      }
    } catch (err) {
      console.error("Failed to delete event:", err);
      toast.error("删除失败");
    }
  };

  const filteredEvents = events.filter((event) => {
    const matchesSearch = event.title
      .toLowerCase()
      .includes(searchQuery.toLowerCase());
    const matchesFilter =
      filterStatus === "all" || event.status === filterStatus;
    return matchesSearch && matchesFilter;
  });

  if (loading) {
    return <div className="text-[#B8A099]">加载中...</div>;
  }

  return (
    <div>
      <div className="mb-6 flex items-center justify-between gap-3 sm:mb-8">
        <h1 className="text-2xl font-bold text-white sm:text-3xl">活动管理</h1>
        <Link href="/admin/events/create" prefetch={false}>
          <Button className="rounded-full bg-[#FF2442] text-white hover:bg-[#FF4D63]">
            + 创建活动
          </Button>
        </Link>
      </div>

      {/* Filters */}
      <div className="mb-6 flex flex-col gap-3 sm:flex-row">
        <Input
          placeholder="搜索活动标题..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="border-[#2D1E1A] bg-[#241918] text-white placeholder-gray-500"
        />
        <select
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value)}
          className="rounded-lg border border-[#2D1E1A] bg-[#241918] px-4 py-2 font-medium text-white sm:w-44"
        >
          <option value="all">全部状态</option>
          <option value="UPCOMING">即将开始</option>
          <option value="ONGOING">进行中</option>
          <option value="COMPLETED">已完成</option>
          <option value="CANCELLED">已取消</option>
        </select>
      </div>

      {/* Mobile Card List (< md) */}
      <div className="space-y-3 md:hidden">
        {filteredEvents.map((event) => {
          const badge = getStatusBadge(event.status);
          return (
            <Card
              key={event.id}
              className="rounded-2xl border-[#2D1E1A] bg-[#1A1311] p-4 text-white"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-semibold text-white">{event.title}</p>
                  <p className="mt-1 text-xs text-[#B8A099]">
                    {event.city} · {event.type}
                  </p>
                </div>
                <span
                  className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold ${badge.cls}`}
                >
                  {badge.label}
                </span>
              </div>

              <div className="mt-3 flex items-center justify-between text-xs text-[#B8A099]">
                <span className="inline-flex items-center gap-1">
                  <CalendarDays className="h-3.5 w-3.5" />
                  {new Date(event.date).toLocaleString("zh-CN", {
                    month: "2-digit",
                    day: "2-digit",
                    hour: "2-digit",
                    minute: "2-digit",
                    timeZone: "Asia/Shanghai",
                  })}
                </span>
                <span className="inline-flex items-center gap-1 text-white">
                  <Users className="h-3.5 w-3.5 text-[#FF2442]" />
                  {event._count.attendances}
                  {event.maxAttendees ? ` / ${event.maxAttendees}` : ""} 人
                </span>
              </div>

              <div className="mt-3.5 grid grid-cols-3 gap-2 border-t border-[#2D1E1A] pt-3">
                <button
                  type="button"
                  onClick={() => void handleOpenRoster(event)}
                  className="rounded-full bg-[#FF2442]/15 py-2 text-xs font-semibold text-[#FF4D63] active:scale-95 transition-transform"
                >
                  名单/手机
                </button>
                <Link
                  href={`/admin/events/${event.id}/edit`}
                  prefetch={false}
                  className="rounded-full bg-[#241918] py-2 text-center text-xs font-medium text-white active:scale-95 transition-transform"
                >
                  编辑
                </Link>
                <button
                  type="button"
                  onClick={() => void handleDeleteEvent(event.id)}
                  className="rounded-full bg-red-500/10 py-2 text-xs font-medium text-red-400 active:scale-95 transition-transform"
                >
                  删除
                </button>
              </div>
            </Card>
          );
        })}
      </div>

      {/* Desktop Events Table (md:+) */}
      <Card className="hidden overflow-hidden border-[#2D1E1A] bg-[#241918] md:block">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="border-b border-[#2D1E1A] bg-[#1A1311]">
              <tr>
                <th className="px-6 py-4 text-left text-sm font-bold text-white">
                  活动
                </th>
                <th className="px-6 py-4 text-left text-sm font-bold text-white">
                  创建者
                </th>
                <th className="px-6 py-4 text-left text-sm font-bold text-white">
                  时间
                </th>
                <th className="px-6 py-4 text-left text-sm font-bold text-white">
                  参加人数
                </th>
                <th className="px-6 py-4 text-left text-sm font-bold text-white">
                  状态
                </th>
                <th className="px-6 py-4 text-left text-sm font-bold text-white">
                  操作
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#2D1E1A]">
              {filteredEvents.map((event) => {
                const badge = getStatusBadge(event.status);
                return (
                  <tr
                    key={event.id}
                    className="transition-colors hover:bg-[#1A1311]/50"
                  >
                    <td className="px-6 py-4">
                      <div>
                        <p className="text-base font-semibold text-white">
                          {event.title}
                        </p>
                        <p className="mt-1 text-sm text-[#B8A099]">
                          {event.city} · {event.type}
                        </p>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div>
                        <p className="text-sm font-medium text-white">
                          {event.creator.name}
                        </p>
                        <p className="mt-1 text-xs text-[#B8A099]">
                          {event.creator.email}
                        </p>
                      </div>
                    </td>
                    <td className="px-6 py-4 text-sm font-medium text-[#B8A099]">
                      {new Date(event.date).toLocaleDateString("zh-CN", {
                        year: "numeric",
                        month: "2-digit",
                        day: "2-digit",
                        timeZone: "Asia/Shanghai",
                      })}
                    </td>
                    <td className="px-6 py-4 font-medium text-[#B8A099]">
                      {event._count.attendances} 人
                    </td>
                    <td className="px-6 py-4">
                      <span
                        className={`inline-block rounded-full px-3 py-1 text-xs font-semibold ${badge.cls}`}
                      >
                        {badge.label}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex gap-2">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => void handleOpenRoster(event)}
                          className="font-medium text-amber-300 hover:bg-amber-400/10 hover:text-amber-200"
                        >
                          名单/手机
                        </Button>
                        <Link
                          href={`/admin/events/${event.id}/edit`}
                          prefetch={false}
                        >
                          <Button
                            variant="ghost"
                            size="sm"
                            className="font-medium text-[#FF2442] hover:bg-[#FF2442]/10 hover:text-[#FF4D63]"
                          >
                            编辑
                          </Button>
                        </Link>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => void handleDeleteEvent(event.id)}
                          className="font-medium text-[#FF2442] hover:bg-red-500/10 hover:text-[#FF4D63]"
                        >
                          删除
                        </Button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Empty state */}
      {filteredEvents.length === 0 && (
        <Card className="border-[#2D1E1A] bg-[#241918] p-12 text-center">
          <div className="mb-4 text-6xl">📭</div>
          <p className="text-lg text-[#B8A099]">暂无活动</p>
        </Card>
      )}

      {/* Attendee & Phone Roster Dialog */}
      <Dialog open={rosterOpen} onOpenChange={setRosterOpen}>
        <DialogContent className="max-h-[85vh] overflow-y-auto border-[#2D1E1A] bg-[#1A1311] text-white sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-white">报名名单与手机号</DialogTitle>
            <DialogDescription className="text-[#B8A099]">
              {rosterEventTitle}
            </DialogDescription>
          </DialogHeader>

          {rosterLoading ? (
            <div className="flex items-center justify-center py-8 text-sm text-[#B8A099]">
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              正在加载报名者信息...
            </div>
          ) : rosterAttendees.length === 0 ? (
            <p className="py-8 text-center text-sm text-[#B8A099]">
              当前暂无报名记录
            </p>
          ) : (
            <div className="space-y-3">
              {rosterAttendees.map((a) => (
                <div
                  key={a.userId}
                  className="rounded-xl border border-[#2D1E1A] bg-[#241918] p-3.5 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-white">
                      {a.name}
                      {a.refundRealName ? `（${a.refundRealName}）` : ""}
                    </p>
                    <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-medium text-[#ff8b72]">
                      {a.attendanceStatus}
                    </span>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-3 text-[#d7c4bd]">
                    {a.phone ? (
                      <a
                        href={`tel:${a.phone}`}
                        className="inline-flex items-center gap-1 font-mono font-semibold text-emerald-300 underline"
                      >
                        <Phone className="h-3.5 w-3.5" />
                        {a.phone}
                      </a>
                    ) : (
                      <span className="text-[#9c847d]">未留手机</span>
                    )}
                    {a.orderCode && (
                      <span>
                        订单：{a.orderCode}（¥{a.amount ?? 0}）
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-[11px] text-[#9c847d]">
                    {[a.city, a.gender, a.ageGroup, a.email]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                </div>
              ))}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
