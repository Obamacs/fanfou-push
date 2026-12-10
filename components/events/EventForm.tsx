"use client";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ImageUpload } from "@/components/ui/ImageUpload";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { EVENT_TYPES, CITIES, EVENT_TYPE_COLORS } from "@/lib/constants";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { CalendarClock, MapPin, Sparkles, Ticket, Users, Wallet } from "lucide-react";

interface EventFormProps {
  mode: "create" | "edit";
  initialData?: {
    id: string;
    title: string;
    type: string;
    city: string;
    address?: string | null;
    date: Date | string;
    maxAttendees: number;
    priceAmount: number;
    description?: string | null;
    imageUrl?: string | null;
    estimatedSpend?: string | null;
    estimatedSpicy?: string | null;
    estimatedCuisine?: string | null;
    alcoholPolicy?: string | null;
  };
  matchId?: string;
  matchMembers?: string[];
}

export function EventForm({ mode, initialData, matchId, matchMembers = [] }: EventFormProps) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const [title, setTitle] = useState(initialData?.title || "");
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
  const [imageUrl, setImageUrl] = useState(initialData?.imageUrl || "");

  // 湖南长沙本地化特色饮食选项
  const [estimatedSpend, setEstimatedSpend] = useState(initialData?.estimatedSpend || "中端品质 (￥100-200/人)");
  const [estimatedSpicy, setEstimatedSpicy] = useState(initialData?.estimatedSpicy || "中辣");
  const [estimatedCuisine, setEstimatedCuisine] = useState(initialData?.estimatedCuisine || "香辣湘菜/川菜");
  const [alcoholPolicy, setAlcoholPolicy] = useState(initialData?.alcoholPolicy || "自由饮酒");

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
    if (isNaN(max) || max < 2 || max > 20) {
      setError("最多人数必须在2-20之间");
      return;
    }

    const price = parseInt(priceAmount, 10);
    if (isNaN(price) || price < 0) {
      setError("费用不能为负数");
      return;
    }

    setLoading(true);

    try {
      const body = {
        title: title.trim(),
        type,
        city,
        address: address.trim() || null,
        date: eventDate.toISOString(),
        maxAttendees: max,
        priceAmount: price,
        description: description.trim() || null,
        imageUrl: imageUrl.trim() || null,
        matchId: matchId || null,
        autoInviteMembers: matchMembers.length > 0 ? matchMembers : undefined,
        estimatedSpend,
        estimatedSpicy,
        estimatedCuisine,
        alcoholPolicy,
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
      {/* Title */}
      <div className="space-y-1.5">
        <Label htmlFor="title" className={labelClass}>活动标题 *</Label>
        <Input
          id="title"
          placeholder="给你的活动起个吸引人的名字"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          disabled={loading}
          className={inputClass}
        />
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
            max="20"
            value={maxAttendees}
            onChange={(e) => setMaxAttendees(e.target.value)}
            disabled={loading}
            className={metricInputClass}
          />
          <div className="mt-2 text-[12px] font-medium text-[#B8A099]">范围：2-20 人</div>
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

      {/* Localized Dining Options (Changsha & Timeleft style) */}
      <div className="bg-[#FFF5F3]/40 border border-[#F0E4E0]/60 rounded-2xl p-5 space-y-4">
        <h3 className="text-sm font-bold text-[#FF2442] flex items-center gap-1.5">
          <Sparkles className="h-4 w-4" />
          长沙同城聚餐匹配要素 (价格/菜系/辣度/饮酒)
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
            <Label className={labelClass}>辣度参考 (长沙特色) *</Label>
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
            <Label className={labelClass}>人均用餐预算 (餐费价格范围) *</Label>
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

      {/* Description */}
      <div className="space-y-1.5">
        <Label htmlFor="description" className={labelClass}>活动描述</Label>
        <Textarea
          id="description"
          placeholder="介绍活动内容、集合地点、注意事项等，让参与者了解更多细节"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          disabled={loading}
          rows={4}
          className="rounded-xl border-[#F0E4E0] bg-white focus:border-[#FF2442] text-[15px]"
        />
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
