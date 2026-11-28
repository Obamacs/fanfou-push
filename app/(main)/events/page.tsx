import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/get-current-user";
import { EventsViewSwitcher } from "@/components/events/EventsViewSwitcher";
import { Sparkles } from "lucide-react";
import { redirect } from "next/navigation";

export default async function EventsPage() {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }

  const userCity = user.city || "上海";

  const [myJoinedEvents, publicCityEvents] = await Promise.all([
    db.event.findMany({
      where: {
        status: "UPCOMING",
        attendances: {
          some: { userId: user.id, status: { in: ["PENDING", "CONFIRMED"] } },
        },
      },
      include: {
        creator: { select: { id: true, name: true, avatarUrl: true } },
        _count: { select: { attendances: { where: { status: "CONFIRMED" } } } },
      },
      orderBy: { date: "asc" },
      take: 100,
    }),
    db.event.findMany({
      where: {
        status: "UPCOMING",
        city: { contains: userCity, mode: "insensitive" },
      },
      include: {
        creator: { select: { id: true, name: true, avatarUrl: true } },
        _count: { select: { attendances: { where: { status: "CONFIRMED" } } } },
      },
      orderBy: { date: "asc" },
      take: 100,
    }),
  ]);

  const joinedIds = new Set(myJoinedEvents.map((e) => e.id));
  const eventsToShow = [
    ...myJoinedEvents,
    ...publicCityEvents.filter((e) => !joinedIds.has(e.id)),
  ];

  return (
    <div className="page-shell">
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8 lg:py-12">
        <div className="mx-auto mb-10 max-w-3xl text-center">
          <div className="mb-4 inline-flex items-center gap-2 rounded-full bg-[#fff0ef] px-3 py-1.5 text-xs font-semibold text-[#ff2442]">
            <Sparkles className="h-3.5 w-3.5" />
            本周开放预订
          </div>
          <h1 className="text-4xl font-semibold tracking-tight text-[#271f1d] sm:text-5xl">
            预订本周四的座位
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-[17px] leading-8 text-[#9d8580]">
            每周四晚 20:00。不需要费心挑选餐厅，也不需要尬聊破冰。选择你的城市，报名入池。周三我们会通过算法为你分配最契合的 5 位陌生人，并在当天揭晓神秘餐厅。
          </p>
        </div>

        <EventsViewSwitcher
          events={eventsToShow}
          userCity={userCity}
          currentUserId={user.id}
        />
      </div>
    </div>
  );
}
