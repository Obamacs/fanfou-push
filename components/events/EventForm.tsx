"use client";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ImageUpload } from "@/components/ui/ImageUpload";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { EVENT_TYPES, CITIES, EVENT_TYPE_COLORS } from "@/lib/constants";
import {
  getActivityVertical,
  parseActivityMeta,
  type ActivityMeta,
} from "@/lib/activity-types";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { CalendarClock, MapPin, Sparkles, Ticket, Users, Wallet } from "lucide-react";

interface EventFormProps {
  mode: "create" | "edit";
  initialData?: {
    id: string;
    title: string;
    titleEn?: string | null;
    type: string;
    city: string;
    address?: string | null;
    date: Date | string;
    maxAttendees: number;
    priceAmount: number;
    description?: string | null;
    descriptionEn?: string | null;
    imageUrl?: string | null;
    estimatedSpend?: string | null;
    estimatedSpicy?: string | null;
    estimatedCuisine?: string | null;
    alcoholPolicy?: string | null;
    activityMeta?: unknown;
  };
  matchId?: string;
  matchMembers?: string[];
}

export function EventForm({ mode, initialData, matchId, matchMembers = [] }: EventFormProps) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const parsedMeta = parseActivityMeta(initialData?.activityMeta);

  const [title, setTitle] = useState(initialData?.title || "");
  const [titleEn, setTitleEn] = useState(initialData?.titleEn || "");
  const [type, setType] = useState(initialData?.type || "");
  const [city, setCity] = useState(initialData?.city || "");
  const [address, setAddress] = useState(initialData?.address || "");
  const [date, setDate] = useState(() => {
    if (!initialData?.date) return "";
    const dt = new Date(initialData.date);
    const offset = dt.getTimezoneOffset() * 60000;
    return new Date(dt.getTime() - offset).toISOString().slice(0, 16);
  });
  const [maxAttendees, setMaxAttendees] = useState(initialData?.maxAttendees?.toString() || "6");
  const [priceAmount, setPriceAmount] = useState(initialData?.priceAmount?.toString() || "0");
  const [description, setDescription] = useState(initialData?.description || "");
  const [descriptionEn, setDescriptionEn] = useState(initialData?.descriptionEn || "");
  const [imageUrl, setImageUrl] = useState(initialData?.imageUrl || "");

  // 餐饮匹配要素
  const [estimatedSpend, setEstimatedSpend] = useState(initialData?.estimatedSpend || "经济实惠 (￥50-100/人)");
  const [estimatedSpicy, setEstimatedSpicy] = useState(initialData?.estimatedSpicy || "微辣");
  const [estimatedCuisine, setEstimatedCuisine] = useState(initialData?.estimatedCuisine || "香辣湘菜/川菜");
  const [alcoholPolicy, setAlcoholPolicy] = useState(initialData?.alcoholPolicy || "自由饮酒");

  // 多场景扩展配置（英语角 / 户外露营 / 城市跑步）
  const [revealHours, setRevealHours] = useState<string>(
    parsedMeta?.revealAddressHoursBefore !== undefined
      ? String(parsedMeta.revealAddressHoursBefore)
      : ""
  );
  const [englishLevel, setEnglishLevel] = useState<NonNullable<ActivityMeta["englishLevel"]>>(
    parsedMeta?.englishLevel || "ALL_LEVELS"
  );
  const [hostLanguage, setHostLanguage] = useState<NonNullable<ActivityMeta["hostLanguage"]>>(
    parsedMeta?.hostLanguage || "BILINGUAL"
  );
  const [topic, setTopic] = useState(parsedMeta?.topic || "");
  const [hasNativeSpeaker, setHasNativeSpeaker] = useState(Boolean(parsedMeta?.hasNativeSpeaker));
  const [campStyle, setCampStyle] = useState<NonNullable<ActivityMeta["campStyle"]>>(
    parsedMeta?.campStyle || "GLAMPING"
  );
  const [campDuration, setCampDuration] = useState<NonNullable<ActivityMeta["duration"]>>(
    parsedMeta?.duration || "FULL_DAY"
  );
  const [gearProvided, setGearProvided] = useState(parsedMeta?.gearProvided ?? true);
  const [gearChecklist, setGearChecklist] = useState(parsedMeta?.gearChecklist || "");
  const [weatherPolicy, setWeatherPolicy] = useState(
    parsedMeta?.weatherPolicy || "遇雨顺延或转为室内咖啡露营"
  );
  const [distanceKm, setDistanceKm] = useState(
    parsedMeta?.distanceKm !== undefined ? String(parsedMeta.distanceKm) : "5"
  );
  const [paceGroup, setPaceGroup] = useState(parsedMeta?.paceGroup || "6:00–7:30 /km 轻松社交跑");
  const [routeType, setRouteType] = useState(parsedMeta?.routeType || "");
  const [bagDrop, setBagDrop] = useState(parsedMeta?.bagDrop ?? true);
  const [afterSocial, setAfterSocial] = useState(parsedMeta?.afterSocial || "跑后咖啡拉伸");
  const [difficulty, setDifficulty] = useState<NonNullable<ActivityMeta["difficulty"]>>(
    parsedMeta?.difficulty || "EASY"
  );

  const vertical = getActivityVertical(type);

  // 高德地图地点实时核对状态
  const [resolvingAmap, setResolvingAmap] = useState(false);
  const [amapPreview, setAmapPreview] = useState<{
    name: string;
    formattedAddress: string;
    district: string;
    latitude: number;
    longitude: number;
    navigationUrl: string;
  } | null>(null);
  const [amapError, setAmapError] = useState("");

  const handleResolveAmap = async () => {
    const q = address.trim();
    if (!q) {
      setAmapError("请先输入活动地点名称或地址");
      return;
    }
    setResolvingAmap(true);
    setAmapError("");
    try {
      const params = new URLSearchParams({ q });
      if (city) params.set("city", city);
      const res = await fetch(`/api/amap/resolve?${params.toString()}`);
      const data = await res.json();
      if (!res.ok) {
        setAmapPreview(null);
        setAmapError(data.error || "高德地图定位失败");
        return;
      }
      setAmapPreview(data.location);
    } catch {
      setAmapError("网络错误，无法连接高德地图");
    } finally {
      setResolvingAmap(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError("");

    if (!title.trim() || !type || !city || !date) {
      setError("请填写所有必填项");
      return;
    }

    const eventDate = new Date(date);
    if (isNaN(eventDate.getTime()) || eventDate <= new Date()) {
      setError("活动时间必须是未来的时间");
      return;
    }

    const max = parseInt(maxAttendees, 10);
    if (isNaN(max) || max < 2 || max > 50) {
      setError("最多人数必须在2-50之间");
      return;
    }

    const price = parseInt(priceAmount, 10);
    if (isNaN(price) || price < 0) {
      setError("费用不能为负数");
      return;
    }

    setLoading(true);

    const parsedRevealHours =
      revealHours.trim() !== "" && !Number.isNaN(Number(revealHours))
        ? Math.max(0, Math.min(168, Math.round(Number(revealHours))))
        : undefined;

    let activityMeta: ActivityMeta | null = null;
    if (vertical === "ENGLISH_CORNER") {
      activityMeta = {
        englishLevel,
        hostLanguage,
        ...(topic.trim() ? { topic: topic.trim() } : {}),
        hasNativeSpeaker,
        revealAddressHoursBefore: parsedRevealHours ?? 0,
      };
    } else if (vertical === "CAMPING") {
      activityMeta = {
        campStyle,
        duration: campDuration,
        difficulty,
        gearProvided,
        ...(gearChecklist.trim() ? { gearChecklist: gearChecklist.trim() } : {}),
        ...(weatherPolicy.trim() ? { weatherPolicy: weatherPolicy.trim() } : {}),
        waiverRequired: true,
        revealAddressHoursBefore: parsedRevealHours ?? 0,
      };
    } else if (vertical === "RUNNING") {
      const km = Number(distanceKm);
      activityMeta = {
        ...(Number.isFinite(km) && km >= 1 ? { distanceKm: km } : {}),
        ...(paceGroup.trim() ? { paceGroup: paceGroup.trim() } : {}),
        ...(routeType.trim() ? { routeType: routeType.trim() } : {}),
        difficulty,
        bagDrop,
        ...(afterSocial.trim() ? { afterSocial: afterSocial.trim() } : {}),
        waiverRequired: true,
        revealAddressHoursBefore: parsedRevealHours ?? 0,
      };
    } else if (parsedRevealHours !== undefined) {
      activityMeta = { revealAddressHoursBefore: parsedRevealHours };
    }

    try {
      const body = {
        title: title.trim(),
        titleEn: titleEn.trim() || null,
        type,
        city,
        address: address.trim() || null,
        date: eventDate.toISOString(),
        maxAttendees: max,
        priceAmount: price,
        description: description.trim() || null,
        descriptionEn: descriptionEn.trim() || null,
        imageUrl: imageUrl.trim() || null,
        matchId: matchId || null,
        autoInviteMembers: matchMembers.length > 0 ? matchMembers : undefined,
        estimatedSpend: vertical === "DINING" ? estimatedSpend : null,
        estimatedSpicy: vertical === "DINING" ? estimatedSpicy : null,
        estimatedCuisine: vertical === "DINING" ? estimatedCuisine : null,
        alcoholPolicy: vertical === "DINING" ? alcoholPolicy : null,
        activityMeta,
      };

      const method = mode === "create" ? "POST" : "PATCH";
      const url = mode === "create" ? "/api/events" : `/api/events/${initialData?.id}`;

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });

      const data = await res.json();

      if (!res.ok) {
        setError(data.error || "操作失败");
        return;
      }

      router.push(mode === "create" ? "/events" : `/events/${initialData?.id}`);
      router.refresh();
    } catch {
      setError("网络错误，请重试");
    } finally {
      setLoading(false);
    }
  };

  const inputClass = "rounded-xl border-[#F0E4E0] bg-white focus:border-[#FF2442] focus:ring-[#FF2442] text-[15px] h-12 transition-colors";
  const labelClass = "text-[13px] font-semibold text-[#2D2420] mb-1.5";
  const panelClass = "rounded-2xl border border-[#F0E4E0] bg-[#FFFDFC] p-4 shadow-[0_8px_24px_rgba(45,36,32,0.04)]";
  const metricInputClass = "mt-3 h-14 rounded-xl border-[#F0E4E0] bg-white text-[24px] font-black text-[#2D2420] focus:border-[#FF2442] focus:ring-[#FF2442]";

  return (
    <form onSubmit={handleSubmit} className="space-y-7">
      {/* Title (ZH + Optional EN) */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="title" className={labelClass}>活动标题（中文）*</Label>
          <Input
            id="title"
            placeholder="例如：长沙天心区 · 周四晚6人盲盒晚餐 / 英语角"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            disabled={loading}
            className={inputClass}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="titleEn" className={labelClass}>English Title（选填 · 英文版展示）</Label>
          <Input
            id="titleEn"
            placeholder="e.g. Changsha English Corner · Café Chat"
            value={titleEn}
            onChange={(e) => setTitleEn(e.target.value)}
            disabled={loading}
            className={inputClass}
          />
        </div>
      </div>

      {/* Image Upload */}
      <div className="space-y-1.5">
        <Label className={labelClass}>活动封面</Label>
        <ImageUpload value={imageUrl} onChange={setImageUrl} label="选择活动封面图片" type="event" />
      </div>

      {/* Type + City */}
      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-1.5">
          <Label className={labelClass}>活动类型 *</Label>
          <Select value={type} onValueChange={(v) => setType(v || "")} disabled={loading}>
            <SelectTrigger className={inputClass}>
              <SelectValue placeholder="选择类型" />
            </SelectTrigger>
            <SelectContent>
              {EVENT_TYPES.map((t) => {
                const c = EVENT_TYPE_COLORS[t];
                return (
                  <SelectItem key={t} value={t}>
                    <span className="flex items-center gap-2">
                      <span>{c?.icon}</span> {t}
                    </span>
                  </SelectItem>
                );
              })}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label className={labelClass}>所在城市 *</Label>
          <Select value={city} onValueChange={(v) => setCity(v || "")} disabled={loading}>
            <SelectTrigger className={inputClass}>
              <SelectValue placeholder="选择城市" />
            </SelectTrigger>
            <SelectContent>
              {CITIES.map((c) => (
                <SelectItem key={c} value={c}>{c}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Address + AMap Resolver */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <Label htmlFor="address" className={`${labelClass} mb-0 flex items-center gap-1.5`}>
            <MapPin className="h-3.5 w-3.5 text-[#1677FF]" />
            活动地点名称 / 详细地址（支持高德精准解析）
          </Label>
          <button
            type="button"
            onClick={() => void handleResolveAmap()}
            disabled={resolvingAmap || loading}
            className="rounded-full border border-[#ff2442]/30 bg-[#fff2ef] px-3 py-1 text-xs font-medium text-[#ff2442] transition hover:bg-[#ff2442] hover:text-white disabled:opacity-50"
          >
            {resolvingAmap ? "高德解析中..." : "高德地图定位核对"}
          </button>
        </div>
        <Input
          id="address"
          placeholder="输入餐厅/场地名称（如：长沙市天心区碧湘楚巷：天符台）"
          value={address}
          onChange={(e) => {
            setAddress(e.target.value);
            setAmapError("");
          }}
          disabled={loading}
          className={inputClass}
        />
        {amapError && (
          <p className="text-xs text-red-500">{amapError}</p>
        )}
        {amapPreview && (
          <div className="overflow-hidden rounded-xl border border-[#e7d8d0] bg-[#fffaf8]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={`/api/amap/static-map?lng=${amapPreview.longitude}&lat=${amapPreview.latitude}&zoom=16`}
              alt={`${amapPreview.name} 高德预览`}
              className="h-44 w-full object-cover"
            />
            <div className="flex flex-wrap items-center justify-between gap-2 p-3 text-xs">
              <div>
                <p className="font-semibold text-[#2d2420]">
                  高德已定位：{amapPreview.name}
                  {amapPreview.district ? `（${amapPreview.district}）` : ""}
                </p>
                <p className="mt-0.5 text-[#8d746d]">{amapPreview.formattedAddress}</p>
              </div>
              <a
                href={amapPreview.navigationUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-[#ff2442] hover:underline"
              >
                高德地图查看 →
              </a>
            </div>
          </div>
        )}
      </div>

      {/* Date + Time */}
      <div className="space-y-1.5">
        <Label htmlFor="date" className={`${labelClass} flex items-center gap-1.5`}>
          <CalendarClock className="h-3.5 w-3.5 text-[#FF2442]" />
          活动时间 *
        </Label>
        <Input
          id="date"
          type="datetime-local"
          value={date}
          onChange={(e) => setDate(e.target.value)}
          disabled={loading}
          className={inputClass}
        />
      </div>

      {/* Max + Price */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className={panelClass}>
          <div className="flex items-start justify-between gap-3">
            <div>
              <Label htmlFor="maxAttendees" className="text-[13px] font-bold text-[#2D2420]">最多人数</Label>
              <p className="mt-1 text-[12px] text-[#8D746D]">控制桌面规模，建议 4-8 人更舒服</p>
            </div>
            <span className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-xl bg-[#ECFFF5]">
              <Users className="h-4 w-4 text-[#07A35A]" />
            </span>
          </div>
          <Input
            id="maxAttendees"
            type="number"
            min="2"
            max="50"
            value={maxAttendees}
            onChange={(e) => setMaxAttendees(e.target.value)}
            disabled={loading}
            className={metricInputClass}
          />
          <div className="mt-2 text-[12px] font-medium text-[#B8A099]">范围：2-50 人（晚餐建议 6 人，英语角 8-12 人，户外/跑步 10-20 人）</div>
        </div>
        <div className={panelClass}>
          <div className="flex items-start justify-between gap-3">
            <div>
              <Label htmlFor="priceAmount" className="text-[13px] font-bold text-[#2D2420]">活动保证金</Label>
              <p className="mt-1 text-[12px] text-[#8D746D]">报名支付页会清晰展示，可用邀请码抵扣</p>
            </div>
            <span className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-xl bg-[#FFF7E8]">
              <Ticket className="h-4 w-4 text-[#D97706]" />
            </span>
          </div>
          <Input
            id="priceAmount"
            type="number"
            min="0"
            value={priceAmount}
            onChange={(e) => setPriceAmount(e.target.value)}
            disabled={loading}
            className={metricInputClass}
          />
          <div className="mt-2 flex items-center gap-1.5 text-[12px] font-medium text-[#B8A099]">
            <Wallet className="h-3.5 w-3.5" />
            单位：元，填 0 表示免费
          </div>
        </div>
      </div>

      {/* Dynamic Vertical Config Panel */}
      {vertical === "ENGLISH_CORNER" ? (
        <div className="space-y-4 rounded-2xl border border-indigo-200/70 bg-indigo-50/40 p-5">
          <h3 className="flex items-center gap-1.5 text-sm font-bold text-indigo-700">
            🗣️ 英语角专属配置（水平 / 主题 / 双语模式）
          </h3>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label className={labelClass}>口语水平要求</Label>
              <Select
                value={englishLevel}
                onValueChange={(v) =>
                  setEnglishLevel(v as NonNullable<ActivityMeta["englishLevel"]>)
                }
                disabled={loading}
              >
                <SelectTrigger className={inputClass}><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL_LEVELS">不限水平 · 开口就好</SelectItem>
                  <SelectItem value="BEGINNER">零基础 / 初级友好</SelectItem>
                  <SelectItem value="INTERMEDIATE">日常口语交流</SelectItem>
                  <SelectItem value="FLUENT">进阶深度讨论</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className={labelClass}>交流语言模式</Label>
              <Select
                value={hostLanguage}
                onValueChange={(v) =>
                  setHostLanguage(v as NonNullable<ActivityMeta["hostLanguage"]>)
                }
                disabled={loading}
              >
                <SelectTrigger className={inputClass}><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="BILINGUAL">中英双语辅助</SelectItem>
                  <SelectItem value="ENGLISH_ONLY">全英文沉浸</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label className={labelClass}>本期讨论主题</Label>
              <Input
                placeholder="例如：Travel, Coffee & City Stories"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                className={inputClass}
              />
            </div>
            <div className="space-y-1.5">
              <Label className={labelClass}>地点提前揭晓（小时，0=立即公开）</Label>
              <Input
                type="number"
                min="0"
                max="168"
                placeholder="0（默认立即公开咖啡馆/场地）"
                value={revealHours}
                onChange={(e) => setRevealHours(e.target.value)}
                className={inputClass}
              />
            </div>
          </div>
          <label className="flex items-center gap-2 text-xs font-medium text-[#2d2420]">
            <input
              type="checkbox"
              checked={hasNativeSpeaker}
              onChange={(e) => setHasNativeSpeaker(e.target.checked)}
              className="h-4 w-4 rounded border-[#e7d8d0] text-[#ff2442]"
            />
            本场包含外教 / 母语者主理人带聊
          </label>
        </div>
      ) : vertical === "CAMPING" ? (
        <div className="space-y-4 rounded-2xl border border-emerald-200/70 bg-emerald-50/40 p-5">
          <h3 className="flex items-center gap-1.5 text-sm font-bold text-emerald-700">
            ⛺ 户外露营专属配置（风格 / 装备 / 天气预案）
          </h3>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label className={labelClass}>露营方式</Label>
              <Select
                value={campStyle}
                onValueChange={(v) =>
                  setCampStyle(v as NonNullable<ActivityMeta["campStyle"]>)
                }
                disabled={loading}
              >
                <SelectTrigger className={inputClass}><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="GLAMPING">轻奢拎包露营</SelectItem>
                  <SelectItem value="CAR_CAMPING">自驾装备露营</SelectItem>
                  <SelectItem value="HIKING_CAMP">轻徒步野营</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className={labelClass}>活动时长</Label>
              <Select
                value={campDuration}
                onValueChange={(v) =>
                  setCampDuration(v as NonNullable<ActivityMeta["duration"]>)
                }
                disabled={loading}
              >
                <SelectTrigger className={inputClass}><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="HALF_DAY">半日轻体验</SelectItem>
                  <SelectItem value="FULL_DAY">全日户外</SelectItem>
                  <SelectItem value="OVERNIGHT">两天一夜过夜</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className={labelClass}>难度等级</Label>
              <Select
                value={difficulty}
                onValueChange={(v) =>
                  setDifficulty(v as NonNullable<ActivityMeta["difficulty"]>)
                }
                disabled={loading}
              >
                <SelectTrigger className={inputClass}><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="EASY">新手友好 · 轻松</SelectItem>
                  <SelectItem value="MODERATE">中等强度</SelectItem>
                  <SelectItem value="CHALLENGING">进阶挑战</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label className={labelClass}>建议自备清单</Label>
              <Input
                placeholder="例如：防晒霜、薄外套、舒适防滑鞋"
                value={gearChecklist}
                onChange={(e) => setGearChecklist(e.target.value)}
                className={inputClass}
              />
            </div>
            <div className="space-y-1.5">
              <Label className={labelClass}>雨天预案</Label>
              <Input
                placeholder="例如：遇雨顺延或转为室内咖啡露营"
                value={weatherPolicy}
                onChange={(e) => setWeatherPolicy(e.target.value)}
                className={inputClass}
              />
            </div>
          </div>
          <label className="flex items-center gap-2 text-xs font-medium text-[#2d2420]">
            <input
              type="checkbox"
              checked={gearProvided}
              onChange={(e) => setGearProvided(e.target.checked)}
              className="h-4 w-4 rounded border-[#e7d8d0] text-[#ff2442]"
            />
            场地提供天幕、帐篷与露营桌椅（新手拎包即可）
          </label>
        </div>
      ) : vertical === "RUNNING" ? (
        <div className="space-y-4 rounded-2xl border border-amber-200/70 bg-amber-50/40 p-5">
          <h3 className="flex items-center gap-1.5 text-sm font-bold text-amber-800">
            🏃 城市跑步专属配置（距离 / 配速 / 路线 / 跑后社交）
          </h3>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label className={labelClass}>跑步距离（km）</Label>
              <Input
                type="number"
                min="1"
                max="50"
                step="0.5"
                value={distanceKm}
                onChange={(e) => setDistanceKm(e.target.value)}
                className={inputClass}
              />
            </div>
            <div className="space-y-1.5">
              <Label className={labelClass}>配速分组</Label>
              <Input
                placeholder="例如：6:00–7:30 /km 轻松社交跑"
                value={paceGroup}
                onChange={(e) => setPaceGroup(e.target.value)}
                className={inputClass}
              />
            </div>
            <div className="space-y-1.5">
              <Label className={labelClass}>运动强度</Label>
              <Select
                value={difficulty}
                onValueChange={(v) =>
                  setDifficulty(v as NonNullable<ActivityMeta["difficulty"]>)
                }
                disabled={loading}
              >
                <SelectTrigger className={inputClass}><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="EASY">新手友好 · 轻松</SelectItem>
                  <SelectItem value="MODERATE">中等强度</SelectItem>
                  <SelectItem value="CHALLENGING">进阶挑战</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label className={labelClass}>路线特色</Label>
              <Input
                placeholder="例如：湘江风光带平路 / 橘子洲环线"
                value={routeType}
                onChange={(e) => setRouteType(e.target.value)}
                className={inputClass}
              />
            </div>
            <div className="space-y-1.5">
              <Label className={labelClass}>跑后社交环节</Label>
              <Input
                placeholder="例如：跑后咖啡拉伸 / 轻食早午餐"
                value={afterSocial}
                onChange={(e) => setAfterSocial(e.target.value)}
                className={inputClass}
              />
            </div>
          </div>
          <label className="flex items-center gap-2 text-xs font-medium text-[#2d2420]">
            <input
              type="checkbox"
              checked={bagDrop}
              onChange={(e) => setBagDrop(e.target.checked)}
              className="h-4 w-4 rounded border-[#e7d8d0] text-[#ff2442]"
            />
            起点提供存包服务
          </label>
        </div>
      ) : (
        <div className="bg-[#FFF5F3]/40 border border-[#F0E4E0]/60 rounded-2xl p-5 space-y-4">
          <h3 className="text-sm font-bold text-[#FF2442] flex items-center gap-1.5">
            <Sparkles className="h-4 w-4" />
            同城聚餐匹配要素 (价格/菜系/辣度/饮酒)
          </h3>
          
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Estimated Cuisine */}
            <div className="space-y-1.5">
              <Label className={labelClass}>餐厅分类 / 菜系倾向 *</Label>
              <Select value={estimatedCuisine} onValueChange={(v) => setEstimatedCuisine(v || "")} disabled={loading}>
                <SelectTrigger className={inputClass}>
                  <SelectValue placeholder="选择菜系" />
                </SelectTrigger>
                <SelectContent>
                  {["香辣湘菜/川菜", "热气火锅", "日韩料理", "经典西餐", "海鲜大餐", "精致粤菜"].map((c) => (
                    <SelectItem key={c} value={c}>{c}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Estimated Spicy */}
            <div className="space-y-1.5">
              <Label className={labelClass}>辣度参考 *</Label>
              <Select value={estimatedSpicy} onValueChange={(v) => setEstimatedSpicy(v || "")} disabled={loading}>
                <SelectTrigger className={inputClass}>
                  <SelectValue placeholder="选择辣度" />
                </SelectTrigger>
                <SelectContent>
                  {["清淡", "微辣", "中辣", "重口味", "无辣不欢"].map((s) => (
                    <SelectItem key={s} value={s}>{s}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Estimated Spend */}
            <div className="space-y-1.5">
              <Label className={labelClass}>人均用餐预算 (餐费现场 AA) *</Label>
              <Select value={estimatedSpend} onValueChange={(v) => setEstimatedSpend(v || "")} disabled={loading}>
                <SelectTrigger className={inputClass}>
                  <SelectValue placeholder="选择价格档次" />
                </SelectTrigger>
                <SelectContent>
                  {[
                    "经济实惠 (￥50-100/人)",
                    "中端品质 (￥100-200/人)",
                    "轻奢小资 (￥200-350/人)",
                    "高端奢华 (￥350+/人)"
                  ].map((p) => (
                    <SelectItem key={p} value={p}>{p}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Alcohol Policy */}
            <div className="space-y-1.5">
              <Label className={labelClass}>饮酒规则 *</Label>
              <Select value={alcoholPolicy} onValueChange={(v) => setAlcoholPolicy(v || "")} disabled={loading}>
                <SelectTrigger className={inputClass}>
                  <SelectValue placeholder="选择规则" />
                </SelectTrigger>
                <SelectContent>
                  {["自由饮酒", "无酒精聚会", "微醺社交"].map((a) => (
                    <SelectItem key={a} value={a}>{a}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </div>
      )}

      {/* Description (ZH + Optional EN) */}
      <div className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="description" className={labelClass}>活动描述（中文）</Label>
          <Textarea
            id="description"
            placeholder="介绍活动内容、集合方式、注意事项等，让参与者了解更多细节"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            disabled={loading}
            rows={4}
            className="rounded-xl border-[#F0E4E0] bg-white focus:border-[#FF2442] text-[15px]"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="descriptionEn" className={labelClass}>English Description（选填 · 英文版展示）</Label>
          <Textarea
            id="descriptionEn"
            placeholder="Optional English summary for international guests switching to EN mode..."
            value={descriptionEn}
            onChange={(e) => setDescriptionEn(e.target.value)}
            disabled={loading}
            rows={3}
            className="rounded-xl border-[#F0E4E0] bg-white focus:border-[#FF2442] text-[15px]"
          />
        </div>
      </div>

      {/* Error */}
      {error && (
        <div className="p-4 bg-red-50 border border-red-100 rounded-2xl text-red-600 text-sm font-medium">
          {error}
        </div>
      )}

      {/* Submit */}
      <Button
        type="submit"
        disabled={loading}
        className="w-full rounded-xl py-3 bg-gradient-to-r from-[#FF2442] to-[#FF6B35] hover:from-[#FF4D63] hover:to-[#FF8C69] text-white text-[15px] font-semibold h-12 shadow-md hover:shadow-lg transition-all duration-200 active:scale-[0.98]"
      >
        {loading ? "提交中..." : mode === "create" ? (
          <span className="flex items-center gap-2">
            <Sparkles className="w-4 h-4" />
            创建活动
          </span>
        ) : (
          <span className="flex items-center gap-2">
            <Sparkles className="w-4 h-4" />
            保存修改
          </span>
        )}
      </Button>
    </form>
  );
}
