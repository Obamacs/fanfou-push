import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/get-current-user";
import { getCachedRuntimeSettings } from "@/lib/cached-queries";
import { getCachedAmapLocation } from "@/lib/amap";
import {
  computeBasePlatformFee,
  getQrReadinessStatus,
} from "@/lib/payment-utils";
import {
  getActivityDetailSection,
  getAddressRevealHours,
  parseActivityMeta,
} from "@/lib/activity-types";
import { getServerLocale } from "@/lib/i18n/server";
import {
  localizeCity,
  localizeDiningTag,
  localizeEventType,
} from "@/lib/i18n/config";
import { calculateEventStatus } from "@/lib/event-utils";
import { AttendButton } from "@/components/events/AttendButton";
import { DeleteEventButton } from "@/components/events/DeleteEventButton";
import { AMap } from "@/components/events/AMap";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EVENT_TYPE_COLORS } from "@/lib/constants";
import { Calendar, MapPin, Users, Ticket, ChevronLeft, Lock } from "lucide-react";
import Link from "next/link";
import Image from "next/image";
import { notFound } from "next/navigation";
import { EventReviewList } from "@/components/events/EventReviewList";
import { EventReviewForm } from "@/components/events/EventReviewForm";
import { ManageAttendance } from "@/components/events/ManageAttendance";
import { MutualConnect } from "@/components/events/MutualConnect";

interface EventDetailPageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ payment?: string }>;
}

export default async function EventDetailPage({ params, searchParams }: EventDetailPageProps) {
  const [{ id }, { payment }, locale, currentUser, runtimeSettings] = await Promise.all([
    params,
    searchParams,
    getServerLocale(),
    getCurrentUser(),
    getCachedRuntimeSettings(),
  ]);
  const isEn = locale === "en";
  const userId = currentUser?.id ?? null;

  const [eventRaw, pendingOrder] = await Promise.all([
    db.event.findUnique({
      where: { id },
      include: {
        creator: { select: { id: true, name: true, avatarUrl: true } },
        attendances: {
          where: { status: { in: ["CONFIRMED", "PENDING", "WAITLISTED"] } },
          include: { user: { select: { id: true, name: true, avatarUrl: true, gender: true, ageGroup: true } } },
          orderBy: { joinedAt: "asc" },
        },
        reviews: { where: { userId: userId || "anonymous" }, select: { id: true } },
        _count: { select: { attendances: { where: { status: "CONFIRMED" } } } },
      },
    }),
    userId
      ? db.reservationOrder.findFirst({
          where: {
            eventId: id,
            userId,
            status: "PENDING",
          },
          select: {
            orderCode: true,
            amount: true,
            platformFee: true,
            depositFee: true,
            couponCode: true,
          },
        })
      : Promise.resolve(null),
  ]);

  if (!eventRaw) notFound();

  let event = eventRaw;
  const calculatedStatus = calculateEventStatus(event.date, event.status);
  if (calculatedStatus !== event.status) {
    event = { ...event, status: calculatedStatus };
    db.event
      .update({ where: { id }, data: { status: calculatedStatus } })
      .catch((err) => console.error(`[EventStatus] Failed to persist status for ${id}:`, err));
  }

  const serviceFeeRate = runtimeSettings.serviceFeeRate;
  const isCreator = userId !== null && userId === event.creatorId;
  const isAdmin = currentUser?.role === "ADMIN";
  const isAttending = event.attendances.some(
    (a) => a.userId === userId && a.status !== "CANCELLED"
  );
  const attendance = event.attendances.find((a) => a.userId === userId);
  const isFull = event._count.attendances >= event.maxAttendees && !isAttending;
  const colors = EVENT_TYPE_COLORS[event.type] || EVENT_TYPE_COLORS["其他"];
  const confirmedAttendees = event.attendances.filter((a) => a.status === "CONFIRMED");
  const waitlistedCount = event.attendances.filter((a) => a.status === "WAITLISTED").length;
  const hasReviewed = event.reviews.length > 0;

  const displayStatus = event.status;
  const isPastEvent = displayStatus === "COMPLETED";
  const isCancelled = displayStatus === "CANCELLED";

  const [ratings, orders] = await Promise.all([
    isPastEvent && attendance?.status === "CONFIRMED" && userId
      ? db.rating.findMany({
          where: { eventId: id, raterId: userId },
        })
      : Promise.resolve([]),
    isPastEvent && (isCreator || isAdmin)
      ? db.reservationOrder.findMany({
          where: { eventId: id, status: "CONFIRMED" },
          select: { userId: true, refundStatus: true },
        })
      : Promise.resolve([]),
  ]);

  const initialRatings: Record<string, "YES" | "NO"> = {};
  ratings.forEach((r) => {
    initialRatings[r.ratedUserId] = r.score === 1 ? "YES" : "NO";
  });

  const eventDate = new Date(event.date);
  const formattedDate = new Intl.DateTimeFormat(isEn ? "en-US" : "zh-CN", {
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "Asia/Shanghai",
  }).format(eventDate);
  const formattedTime = new Intl.DateTimeFormat(isEn ? "en-US" : "zh-CN", {
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "Asia/Shanghai",
  }).format(eventDate);

  // Dynamic Reveal Logic (24h blind dinner vs configurable English Corner / Outdoor meeting point)
  const now = new Date();
  const hasPro = Boolean(
    currentUser &&
      (currentUser.role === "ADMIN" ||
        (currentUser.isPro && (!currentUser.proExpireAt || currentUser.proExpireAt > now)) ||
        currentUser.subscriptionStatus === "ACTIVE")
  );

  const activityMeta = parseActivityMeta(event.activityMeta);
  const revealHours = getAddressRevealHours(event.type, activityMeta);
  const verticalDetail = getActivityDetailSection(
    event.type,
    event.activityMeta,
    locale
  );

  const revealTime = new Date(eventDate.getTime() - revealHours * 60 * 60 * 1000);
  const isConfirmedAttendee = attendance?.status === "CONFIRMED";
  const isPublicMeetingPoint = revealHours === 0;
  const isAddressRevealed =
    isPublicMeetingPoint ||
    (Boolean(currentUser) &&
      (isCreator || isAdmin || (isConfirmedAttendee && now >= revealTime)));

  const displayTitle = isEn ? event.titleEn || event.title : event.title;
  const displayDescription = isEn
    ? event.descriptionEn || event.description
    : event.description;

  // 2. Attendee Reveal: At event start time, strictly only for confirmed attendees / creator / admin
  const isAttendeeRevealed =
    Boolean(currentUser) &&
    (isCreator || isAdmin || (isConfirmedAttendee && now >= eventDate));

  // 3. Resolve exact AMap venue address & coordinates ONLY when address is revealed
  const resolvedLocation =
    isAddressRevealed && event.address
      ? await getCachedAmapLocation(event.address, event.city)
      : null;

  const mapLatitude = event.latitude ?? resolvedLocation?.latitude ?? null;
  const mapLongitude = event.longitude ?? resolvedLocation?.longitude ?? null;

  if (
    resolvedLocation &&
    (event.latitude === null || event.longitude === null)
  ) {
    db.event
      .update({
        where: { id: event.id },
        data: {
          latitude: resolvedLocation.latitude,
          longitude: resolvedLocation.longitude,
        },
      })
      .catch((err) =>
        console.error(`[AMap] Failed to persist coordinates for ${event.id}:`, err)
      );
  }

  const basePlatformFee = computeBasePlatformFee(
    event.estimatedSpend,
    serviceFeeRate
  );
  const qrStatus = getQrReadinessStatus({
    wechatQRCodeUrl: runtimeSettings.wechatQRCodeUrl,
    alipayQRCodeUrl: runtimeSettings.alipayQRCodeUrl,
  });

  const displayStatusLabel = isEn
    ? displayStatus === "UPCOMING"
      ? "Upcoming"
      : displayStatus === "ONGOING"
        ? "Ongoing"
        : displayStatus === "COMPLETED"
          ? "Completed"
          : "Cancelled"
    : displayStatus === "UPCOMING"
      ? "即将开始"
      : displayStatus === "ONGOING"
        ? "进行中"
        : displayStatus === "COMPLETED"
          ? "已结束"
          : "已取消";

  return (
    <div className="min-h-screen bg-[#FFFAF8]">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8">
        {/* Back */}
        <Link href="/events" className="inline-flex items-center gap-1 text-[15px] text-[#B8A099] hover:text-[#2D2420] mb-6 transition-colors">
          <ChevronLeft className="w-4 h-4" />
          {isEn ? "Back to Events" : "返回活动列表"}
        </Link>

        {/* Banners */}
        {payment === "success" && (
          <div className="mb-6 p-4 bg-green-50 border border-green-100 rounded-2xl text-green-700 text-sm font-medium">
            报名成功！期待与你相见
          </div>
        )}
        {payment === "cancelled" && (
          <div className="mb-6 p-4 bg-amber-50 border border-amber-100 rounded-2xl text-amber-700 text-sm font-medium">
            已取消支付，如需报名请重试
          </div>
        )}

        {/* Hero image */}
        <div className="relative aspect-[2/1] bg-[#FFF5F3] rounded-3xl overflow-hidden mb-8">
          {event.imageUrl ? (
            <Image
              src={event.imageUrl}
              alt={event.title}
              fill
              className="object-cover"
              preload
              sizes="(max-width: 896px) 100vw, 896px"
            />
          ) : (
            <div className={`w-full h-full flex items-center justify-center ${colors.bg}`}>
              <span className="text-8xl">{colors.icon}</span>
            </div>
          )}
        </div>

        {/* Title section */}
        <div className="mb-8">
          <div className="flex flex-wrap items-center gap-2 mb-3">
            <span className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-medium ${colors.bg} ${colors.text}`}>
              {colors.icon} {localizeEventType(event.type, locale)}
            </span>
            <span className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-medium ${
              displayStatus === "UPCOMING" ? "bg-[#FFF0F3] text-[#FF2442]" :
              displayStatus === "ONGOING" ? "bg-green-50 text-green-600" :
              displayStatus === "COMPLETED" ? "bg-[#FFF5F3] text-[#B8A099]" :
              "bg-red-50 text-red-600"
            }`}>
              {displayStatusLabel}
            </span>
          </div>
          <h1 className="text-[32px] sm:text-[34px] font-bold text-[#2D2420] tracking-tight leading-tight">
            {displayTitle}
          </h1>
        </div>

        {/* Info grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-8">
          <Card className="border-0 shadow-sm rounded-2xl p-5 bg-white">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-[#FFFAF8] flex items-center justify-center flex-shrink-0">
                <Calendar className="w-4 h-4 text-[#2D2420]" />
              </div>
              <div>
                <div className="text-xs text-[#B8A099] mb-0.5">{isEn ? "Date & Time" : "时间"}</div>
                <div className="text-[15px] font-semibold text-[#2D2420]">{formattedDate}</div>
                <div className="text-[13px] text-[#B8A099]">{formattedTime}</div>
              </div>
            </div>
          </Card>

          <Card className="border-0 shadow-sm rounded-2xl p-5 bg-white">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-[#FFFAF8] flex items-center justify-center flex-shrink-0">
                <MapPin className="w-4 h-4 text-[#2D2420]" />
              </div>
              <div>
                <div className="text-xs text-[#B8A099] mb-0.5">{isEn ? "Location" : "地点"}</div>
                <div className="text-[15px] font-semibold text-[#2D2420]">
                  {localizeCity(event.city, locale)}
                </div>
                {event.address && (
                  <div className="text-[13px] text-[#B8A099] flex items-center gap-1">
                    {isAddressRevealed ? (
                      <span className="text-[#5d4741]">
                        {resolvedLocation?.formattedAddress || event.address}
                      </span>
                    ) : (
                      <>
                        <Lock className="w-3 h-3" />
                        {isEn
                          ? `Exact venue unlocks ${revealHours}h before start for confirmed guests`
                          : `地点将在活动前 ${revealHours} 小时向已确认报名者揭晓`}
                      </>
                    )}
                  </div>
                )}
              </div>
            </div>
          </Card>

          <Card className="border-0 shadow-sm rounded-2xl p-5 bg-white">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-[#FFFAF8] flex items-center justify-center flex-shrink-0">
                <Ticket className="w-4 h-4 text-[#2D2420]" />
              </div>
              <div>
                <div className="text-xs text-[#B8A099] mb-0.5">
                  {isEn ? "Transparent Pricing (Excludes Meal)" : "费用说明（不含餐费）"}
                </div>
                {event.priceAmount === 0 ? (
                  <div className="text-[15px] font-semibold text-[#2D2420]">
                    {isEn ? "No Deposit · On-Site AA Split" : "免押金报名 · 餐费现场 AA"}
                  </div>
                ) : (
                  <div className="space-y-1">
                    <div className="text-[14px] font-semibold text-[#2D2420]">
                      {isEn
                        ? `Service Fee ¥${basePlatformFee} (waivable) + ¥${event.priceAmount} Refundable Deposit`
                        : `服务费 ￥${basePlatformFee}（有券可免）+ 押金 ￥${event.priceAmount}（赴约全退）`}
                    </div>
                    <div className="text-[12px] text-[#8f7772]">
                      {isEn
                        ? "Meal/drinks split AA on-site. Deposit refunded within 24–48h after attending."
                        : "餐费不含在内，到店用餐后大家现场 AA；按时赴约后 24–48 小时内转账退还押金。"}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </Card>

          <Card className="border-0 shadow-sm rounded-2xl p-5 bg-white">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-[#FFFAF8] flex items-center justify-center flex-shrink-0">
                <Users className="w-4 h-4 text-[#2D2420]" />
              </div>
              <div>
                <div className="text-xs text-[#B8A099] mb-0.5">{isEn ? "Capacity" : "名额"}</div>
                <div className="text-[15px] font-semibold text-[#2D2420]">
                  {event._count.attendances} / {event.maxAttendees} {isEn ? "guests" : "人"}
                </div>
                {isFull && (
                  <div className="text-[13px] text-orange-500">
                    {isEn ? "Full (Waitlist open)" : "已满员"}
                  </div>
                )}
                {!isFull && event._count.attendances < event.maxAttendees && (
                  <div className="text-[13px] text-[#B8A099]">
                    {isEn
                      ? `${event.maxAttendees - event._count.attendances} spots remaining`
                      : `剩余 ${event.maxAttendees - event._count.attendances} 个名额`}
                  </div>
                )}
              </div>
            </div>
          </Card>
        </div>

        {/* Description */}
        {displayDescription && (
          <div className="mb-8">
            <h2 className="text-[19px] font-semibold text-[#2D2420] mb-3">
              {isEn ? "About This Gathering" : "关于活动"}
            </h2>
            <p className="text-[15px] text-[#755f58] leading-relaxed whitespace-pre-wrap">
              {displayDescription}
            </p>
          </div>
        )}

        {/* Structured Vertical Details (English Corner / Outdoor Camping / City Running) */}
        {verticalDetail && (
          <div className="mb-8 space-y-4 rounded-3xl border border-[#e7d8d0] bg-white p-6 shadow-xs">
            <h2 className="text-[17px] font-bold text-[#1f1715]">
              {verticalDetail.heading}
            </h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {verticalDetail.items.map((item) => (
                <div key={item.label} className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-[#F0E4E0]/60 bg-[#fbf7f4] text-lg">
                    {item.icon}
                  </div>
                  <div>
                    <div className="text-[11px] text-[#9b847c]">{item.label}</div>
                    <div className="text-[13.5px] font-semibold text-[#2D2420]">
                      {item.value}
                    </div>
                  </div>
                </div>
              ))}
            </div>
            {verticalDetail.waiverNotice && (
              <div className="rounded-xl border border-amber-200/80 bg-amber-50/80 px-4 py-3 text-xs leading-6 text-amber-900">
                ⚠️ {verticalDetail.waiverNotice}
              </div>
            )}
          </div>
        )}

        {/* Localized Dining Expectations */}
        {(event.estimatedSpend || event.estimatedSpicy || event.estimatedCuisine || event.alcoholPolicy) && (
          <div className="bg-[#FFF5F3]/50 border border-[#F0E4E0]/60 rounded-3xl p-6 mb-8 space-y-4 shadow-[0_1px_3px_rgba(240,228,224,0.2)]">
            <h2 className="text-[17px] font-bold text-[#FF2442] flex items-center gap-1.5 mb-2">
              {isEn ? "🍴 Dining Style & Budget Reference" : "🍴 聚餐特色与消费参考"}
            </h2>
            <div className="grid grid-cols-2 gap-5">
              {event.estimatedCuisine && (
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-white border border-[#F0E4E0]/45 flex items-center justify-center flex-shrink-0 text-xl shadow-xs">
                    🍽️
                  </div>
                  <div>
                    <div className="text-[11px] text-[#B8A099]">{isEn ? "Cuisine" : "推荐菜系"}</div>
                    <div className="text-[13.5px] font-bold text-[#2D2420]">
                      {localizeDiningTag(event.estimatedCuisine, locale)}
                    </div>
                  </div>
                </div>
              )}

              {event.estimatedSpicy && (
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-white border border-[#F0E4E0]/45 flex items-center justify-center flex-shrink-0 text-xl shadow-xs">
                    🌶️
                  </div>
                  <div>
                    <div className="text-[11px] text-[#B8A099]">{isEn ? "Spice Level" : "辣度参考"}</div>
                    <div className="text-[13.5px] font-bold text-[#2D2420]">
                      {localizeDiningTag(event.estimatedSpicy, locale)}
                    </div>
                  </div>
                </div>
              )}

              {event.estimatedSpend && (
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-white border border-[#F0E4E0]/45 flex items-center justify-center flex-shrink-0 text-xl shadow-xs">
                    💰
                  </div>
                  <div>
                    <div className="text-[11px] text-[#B8A099]">{isEn ? "Est. Meal Budget (AA)" : "餐费人均估算"}</div>
                    <div className="text-[13.5px] font-bold text-[#2D2420]">
                      {localizeDiningTag(event.estimatedSpend, locale)}
                    </div>
                  </div>
                </div>
              )}

              {event.alcoholPolicy && (
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-white border border-[#F0E4E0]/45 flex items-center justify-center flex-shrink-0 text-xl shadow-xs">
                    🍺
                  </div>
                  <div>
                    <div className="text-[11px] text-[#B8A099]">{isEn ? "Alcohol Policy" : "饮酒社交规则"}</div>
                    <div className="text-[13.5px] font-bold text-[#2D2420]">
                      {localizeDiningTag(event.alcoholPolicy, locale)}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Map */}
        {event.type !== "POOL" ? (
          <div className="mb-8">
            <h2 className="text-[19px] font-semibold text-[#2D2420] mb-3">活动地点</h2>
            <Card className="border-0 shadow-sm rounded-2xl overflow-hidden bg-white">
              {isAddressRevealed ? (
                <AMap
                  eventId={event.id}
                  latitude={mapLatitude}
                  longitude={mapLongitude}
                  address={event.address}
                  city={event.city}
                  title={event.title}
                  resolvedName={resolvedLocation?.name ?? null}
                  resolvedAddress={resolvedLocation?.formattedAddress ?? null}
                  district={resolvedLocation?.district ?? null}
                />
              ) : (
                <div className="h-[200px] bg-[#FFF5F3] flex flex-col items-center justify-center p-6 text-center">
                  <Lock className="w-8 h-8 text-[#B8A099] mb-3 opacity-50" />
                  <p className="text-[15px] font-medium text-[#2D2420]">保持神秘，遇见惊喜</p>
                  <p className="text-[13px] text-[#B8A099] mt-1 max-w-[250px]">
                    为了给你最纯粹的盲盒交友体验，具体地点将在活动开始前 24 小时准时揭晓
                  </p>
                </div>
              )}
            </Card>
          </div>
        ) : (
          <div className="mb-8">
            <h2 className="text-[19px] font-semibold text-[#2D2420] mb-3">餐厅安排</h2>
            <Card className="border-0 shadow-sm rounded-2xl overflow-hidden bg-white">
              <div className="h-[200px] bg-[#FFF5F3] flex flex-col items-center justify-center p-6 text-center">
                <Lock className="w-8 h-8 text-[#B8A099] mb-3 opacity-50" />
                <p className="text-[15px] font-medium text-[#2D2420]">算法分桌中</p>
                <p className="text-[13px] text-[#B8A099] mt-1 max-w-[280px]">
                  周三我们将为你精准匹配 5 位同桌伙伴，周四你将收到具体的餐厅地址和座位信息。
                </p>
              </div>
            </Card>
          </div>
        )}

        {/* Attendees */}
        <div className="mb-8">
          <h2 className="text-[19px] font-semibold text-[#2D2420] mb-3">
            参加者 ({confirmedAttendees.length})
          </h2>
          <Card className="border-0 shadow-sm rounded-2xl p-5 bg-white">
            {confirmedAttendees.length > 0 ? (
              <div className="flex flex-wrap gap-4">
                {confirmedAttendees.map((att) => {
                  const isMe = userId === att.userId;
                  const showReal = isAttendeeRevealed || isMe;
                  const genderLabel = att.user.gender === "MALE" ? "男生" : att.user.gender === "FEMALE" ? "女生" : "神秘人";
                  
                  return (
                    <div key={att.userId} className="flex flex-col items-center gap-1.5">
                      <div className={`w-11 h-11 rounded-full flex items-center justify-center text-sm font-semibold ${showReal ? 'bg-[#FF2442]/10 text-[#FF2442]' : 'bg-[#FFF5F3] text-[#B8A099]'}`}>
                        {showReal ? att.user.name.charAt(0) : "?"}
                      </div>
                      <span className="text-xs text-[#B8A099] max-w-[64px] truncate text-center">
                        {showReal ? att.user.name : (att.user.ageGroup ? `${att.user.ageGroup} ${genderLabel}` : genderLabel)}
                      </span>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-[15px] text-[#B8A099]">还没有参加者，来做第一个吧</p>
            )}
            {waitlistedCount > 0 && (
              <div className="mt-4 pt-4 border-t border-[#F0E4E0]">
                <p className="text-sm text-[#B8A099]">{waitlistedCount} 人在候补中</p>
              </div>
            )}
            {!isAttendeeRevealed && confirmedAttendees.length > 0 && (
              <div className="mt-4 pt-4 border-t border-[#F0E4E0] flex items-center gap-2 text-sm text-[#B8A099]">
                <Lock className="w-3 h-3" />
                <span>小伙伴的真实身份将在活动开始时揭晓</span>
              </div>
            )}
          </Card>
        </div>

        {/* Attendance Verification Management */}
        {(isCreator || isAdmin) && isPastEvent && (
          <ManageAttendance eventId={event.id} attendees={confirmedAttendees} orders={orders} />
        )}

        {/* Mutual Connect Section */}
        {isPastEvent && attendance?.status === "CONFIRMED" && userId && (
          <MutualConnect 
            eventId={event.id} 
            attendees={confirmedAttendees} 
            currentUserId={userId} 
            initialRatings={initialRatings} 
          />
        )}

        {/* Reviews Section */}
        {isPastEvent && (
          <div className="mt-8 border-t border-[#F0E4E0] pt-8">
            <h2 className="text-[24px] font-bold text-[#2D2420] mb-6">体验与反馈</h2>
            
            {/* Show review form if user attended and hasn't reviewed yet */}
            {attendance?.status === "CONFIRMED" && !hasReviewed && (
              <EventReviewForm eventId={event.id} />
            )}
            
            <EventReviewList eventId={event.id} />
          </div>
        )}

        {/* Creator */}
        <Card className="border-0 shadow-sm rounded-2xl p-5 bg-white mb-8">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-[#FF2442]/10 flex items-center justify-center font-semibold text-[#FF2442]">
              {event.creator.name.charAt(0)}
            </div>
            <div>
              <div className="text-xs text-[#B8A099]">发起人</div>
              <div className="text-[15px] font-semibold text-[#2D2420]">{event.creator.name}</div>
            </div>
          </div>
        </Card>

        {/* Payment & Registration Summary Panel (Always visible so fees & payment channels are clear upfront) */}
        {!isPastEvent && !isCancelled && (
          <Card className="mb-6 rounded-2xl border border-[#f0dfd7] bg-white p-5 shadow-xs">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-bold text-[#2D2420]">
                    {isEn ? "Payment & Booking Summary" : "报名费用与收款方式"}
                  </span>
                  <span className="rounded-full bg-[#07C160]/10 px-2.5 py-0.5 text-[11px] font-semibold text-[#07C160]">
                    {isEn ? "WeChat Pay" : "微信扫码"}
                  </span>
                  <span className="rounded-full bg-[#1677FF]/10 px-2.5 py-0.5 text-[11px] font-semibold text-[#1677FF]">
                    {isEn ? "Alipay" : "支付宝扫码"}
                  </span>
                </div>
                <p className="text-xs leading-6 text-[#755f58]">
                  {isEn
                    ? `1) Booking Service Fee: ¥${basePlatformFee} (waived to ¥0 w/ welcome coupon or invite)  ·  2) Refundable Deposit: ¥${event.priceAmount} (100% refunded within 24–48h after attending)  ·  3) On-site AA bill split (not included).`
                    : `① 报名服务费 ￥${basePlatformFee}（新人券 / 好友邀请码 / Pro 会员可抵扣为 ￥0） · ② 出席押金 ￥${event.priceAmount}（按时赴约后 24–48 小时全额退还） · ③ 餐费不含在内，到店现场 AA。`}
                </p>
              </div>
              <Link
                href="/pricing"
                className="shrink-0 text-xs font-medium text-[#ff2442] hover:underline"
              >
                {isEn ? "Full pricing rules →" : "查看完整收费说明 →"}
              </Link>
            </div>

            {(isAdmin || isCreator) && (
              <div
                className={`mt-4 flex flex-col gap-2 rounded-xl border p-3 text-xs sm:flex-row sm:items-center sm:justify-between ${
                  qrStatus.anyReady
                    ? "border-emerald-200 bg-emerald-50/70 text-emerald-900"
                    : "border-amber-300 bg-amber-50 text-amber-900"
                }`}
              >
                <div>
                  {qrStatus.anyReady ? (
                    <span>
                      ✅ 收款码状态正常（微信：{qrStatus.wechatReady ? "已就绪" : "未就绪"} · 支付宝：{qrStatus.alipayReady ? "已就绪" : "未就绪"}）。普通用户点击下方报名即可扫码付款。
                    </span>
                  ) : (
                    <span>
                      ⚠️ <strong>当前后台收款码尚未上传真实图片</strong>（检测到占位测试图或为空），普通用户无法扫码付款！请先上传真实微信/支付宝收款码。
                    </span>
                  )}
                </div>
                <div className="flex shrink-0 gap-2">
                  <Link
                    href="/admin/settings"
                    className="rounded-full bg-[#1f1715] px-3 py-1 font-semibold text-white hover:bg-[#332622]"
                  >
                    去配置收款码
                  </Link>
                  <Link
                    href="/admin/orders"
                    className="rounded-full border border-[#d9c8c0] bg-white px-3 py-1 font-medium text-[#2d2420] hover:bg-[#fbf7f4]"
                  >
                    财务对账
                  </Link>
                </div>
              </div>
            )}
          </Card>
        )}

        {/* Actions */}
        <div className="flex flex-col gap-3 sm:flex-row">
          {isCreator ? (
            <>
              <Link href={`/events/${event.id}/edit`}>
                <Button className="rounded-full px-6 bg-[#FF2442] hover:bg-[#FF4D63] text-white font-medium">
                  编辑活动
                </Button>
              </Link>
              <DeleteEventButton eventId={event.id} />
            </>
          ) : currentUser ? (
            isPastEvent || isCancelled ? (
              <Button disabled className="w-full rounded-full bg-[#E8DCD8] text-white font-medium py-6 text-lg cursor-not-allowed">
                {isCancelled ? "活动已取消" : "活动已结束"}
              </Button>
            ) : (
              <AttendButton
                eventId={event.id}
                initialIsAttending={isAttending}
                initialStatus={
                  (attendance?.status as "CONFIRMED" | "PENDING" | "WAITLISTED" | null) || null
                }
                isFull={isFull}
                priceAmount={event.priceAmount}
                estimatedSpend={event.estimatedSpend}
                serviceFeeRate={serviceFeeRate}
                initialOrderCode={pendingOrder?.orderCode}
                initialOrderAmount={pendingOrder?.amount}
                initialPlatformFee={pendingOrder?.platformFee}
                initialDepositFee={pendingOrder?.depositFee}
                initialCouponCode={pendingOrder?.couponCode}
                initialWechatQRCodeUrl={runtimeSettings.wechatQRCodeUrl}
                initialAlipayQRCodeUrl={runtimeSettings.alipayQRCodeUrl}
                initialUserBilling={{
                  hasPro,
                  phone: currentUser.phone ?? null,
                  refundMethod: (currentUser.refundMethod as "WECHAT" | "ALIPAY" | null) ?? null,
                  refundAccount: currentUser.refundAccount ?? null,
                  refundRealName: currentUser.refundRealName ?? null,
                }}
              />
            )
          ) : isPastEvent || isCancelled ? (
            <Link href="/events" className="w-full sm:w-auto">
              <Button variant="outline" className="w-full rounded-full border-[#e7d8d0] px-6 py-5 text-sm font-medium text-[#2D2420]">
                {isCancelled ? "活动已取消 · 查看其他餐桌" : "活动已结束 · 查看近期开放餐桌"}
              </Button>
            </Link>
          ) : (
            <div className="flex w-full flex-col gap-3 rounded-2xl border border-[#f0dfd7] bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-sm font-semibold text-[#2D2420]">
                  {isEn
                    ? "Ready to join? Log in to reserve your spot"
                    : "想加入这一桌？登录后即可锁定席位"}
                </p>
                <p className="mt-1 text-xs text-[#8f7772]">
                  {isEn
                    ? "Sign up in 10 seconds with phone SMS or email. Welcome coupons waive the service fee (on-site AA split)."
                    : "支持 11 位手机号 10 秒短信注册，新用户可领抵扣券免报名服务费（餐费现场 AA）。"}
                </p>
              </div>
              <div className="flex shrink-0 flex-wrap gap-2.5">
                <Link href={`/login?next=/events/${event.id}`}>
                  <Button className="rounded-full bg-[#FF2442] px-6 text-white hover:bg-[#e11c38]">
                    {isEn ? "Log in & Reserve" : "登录并报名"}
                  </Button>
                </Link>
                <Link href="/register">
                  <Button variant="outline" className="rounded-full border-[#e7d8d0] bg-[#fbf7f4] px-5 text-[#2D2420] hover:bg-[#f2e7e1]">
                    {isEn ? "Sign Up" : "手机号注册"}
                  </Button>
                </Link>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
