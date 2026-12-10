"use client";

import { Button } from "@/components/ui/button";
import { useState, useEffect, useCallback } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import {
  AlertTriangle,
  BellRing,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  QrCode,
  ClipboardList,
  Wallet,
  Sparkles,
  Smartphone,
} from "lucide-react";
import { ImageUpload } from "@/components/ui/ImageUpload";
import { useToast } from "@/components/ui/toast";
import { useRouter } from "next/navigation";
import {
  computeBasePlatformFee,
  isLikelyPlaceholderQrUrl,
} from "@/lib/payment-utils";
import { useLocale } from "@/components/i18n/LocaleProvider";

type AttendanceStatus = "CONFIRMED" | "PENDING" | "WAITLISTED" | null;

interface CouponItem {
  id: string;
  code: string;
  welcomeText: string;
  isUsed: boolean;
  isExpired: boolean;
}

interface UserBillingInfo {
  hasPro: boolean;
  phone?: string | null;
  refundMethod: "WECHAT" | "ALIPAY" | null;
  refundAccount: string | null;
  refundRealName: string | null;
}

interface AttendButtonProps {
  eventId: string;
  initialIsAttending: boolean;
  initialStatus: AttendanceStatus;
  isFull: boolean;
  priceAmount: number;
  estimatedSpend?: string | null;
  serviceFeeRate?: number;
  initialOrderCode?: string | null;
  initialOrderAmount?: number | null;
  initialPlatformFee?: number | null;
  initialDepositFee?: number | null;
  initialCouponCode?: string | null;
  initialWechatQRCodeUrl?: string;
  initialAlipayQRCodeUrl?: string;
  initialUserBilling?: UserBillingInfo;
}

function QRCodeRenderer({
  type,
  customUrl,
  amount,
  orderCode,
  isEn,
}: {
  type: "wechat" | "alipay";
  customUrl?: string;
  amount: number;
  orderCode?: string | null;
  isEn: boolean;
}) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const isWeChat = type === "wechat";
  const channelLabel = isWeChat
    ? isEn
      ? "WeChat Pay"
      : "微信支付"
    : isEn
      ? "Alipay"
      : "支付宝";

  const isPlaceholder = isLikelyPlaceholderQrUrl(customUrl);
  const showRealImage = Boolean(
    customUrl && !isPlaceholder && failedUrl !== customUrl
  );

  return (
    <div className="flex w-full flex-col items-center rounded-3xl border border-[#F0E4E0] bg-white p-5 shadow-xs">
      {showRealImage && customUrl ? (
        <>
          <div className="relative flex h-56 w-56 items-center justify-center overflow-hidden rounded-2xl border border-[#F0E4E0] bg-white p-2 sm:h-60 sm:w-60">
            {/* Native img allows iPhone Safari / WeChat long-press QR scan & save */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={customUrl}
              alt={`${channelLabel}收款码`}
              className="h-full w-full object-contain"
              onError={() => setFailedUrl(customUrl)}
            />
          </div>
          <p className="mt-3 text-center text-xs font-semibold text-[#2D2420]">
            {isEn
              ? `Scan or long-press with ${channelLabel} to pay ¥${amount}`
              : `使用${channelLabel}扫一扫（手机端可长按或保存图片扫码）支付 ￥${amount}`}
          </p>
          <a
            href={customUrl}
            download={`fanfou-${type}-qr${orderCode ? `-${orderCode}` : ""}.png`}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-2.5 inline-flex items-center gap-1.5 rounded-full border border-[#e7d8d0] bg-[#fbf7f4] px-3.5 py-1.5 text-[11px] font-medium text-[#5d4741] transition hover:border-[#ff2442]/40 hover:text-[#ff2442]"
          >
            <Download className="h-3.5 w-3.5" />
            {isEn ? "Save / Open Full QR" : "保存 / 查看大图收款码"}
          </a>
        </>
      ) : (
        <div className="flex w-full flex-col items-center rounded-2xl border border-amber-200 bg-amber-50/80 px-4 py-6 text-center">
          <AlertTriangle className="mb-2 h-8 w-8 text-amber-500" />
          <p className="text-sm font-semibold text-amber-900">
            {isEn
              ? `${channelLabel} QR code is being updated`
              : `${channelLabel}收款码正在更新配置中`}
          </p>
          <p className="mt-1.5 text-xs leading-5 text-amber-800/90">
            {isEn
              ? "Please try the other payment tab, or contact admin@meal-meet.com with your order code so we can send you a direct payment link."
              : "请先切换另一支付方式，或保留下方专属备注码联系管理员（admin@meal-meet.com）获取最新收款码完成锁座。"}
          </p>
        </div>
      )}
    </div>
  );
}


export function AttendButton({
  eventId,
  initialIsAttending,
  initialStatus,
  isFull,
  priceAmount,
  estimatedSpend = "中端品质 (￥100-200/人)",
  serviceFeeRate = 20,
  initialOrderCode = null,
  initialOrderAmount = null,
  initialPlatformFee = null,
  initialDepositFee = null,
  initialCouponCode = null,
  initialWechatQRCodeUrl,
  initialAlipayQRCodeUrl,
  initialUserBilling,
}: AttendButtonProps) {
  const { toast } = useToast();
  const router = useRouter();
  const { locale } = useLocale();
  const isEn = locale === "en";
  const [isAttending, setIsAttending] = useState(initialIsAttending);
  const [status, setStatus] = useState<AttendanceStatus>(initialStatus);
  const [loading, setLoading] = useState(false);
  const [notifyingPaid, setNotifyingPaid] = useState(false);
  const [orderCode, setOrderCode] = useState<string | null>(initialOrderCode);
  const [isPayDialogOpen, setIsPayDialogOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [copiedAmount, setCopiedAmount] = useState(false);
  const [activeQR, setActiveQR] = useState<"wechat" | "alipay">(() => {
    if (
      isLikelyPlaceholderQrUrl(initialWechatQRCodeUrl) &&
      !isLikelyPlaceholderQrUrl(initialAlipayQRCodeUrl)
    ) {
      return "alipay";
    }
    return "wechat";
  });

  // 新增 2 笔费用明细的响应式状态与数据源
  const [orderAmount, setOrderAmount] = useState<number | null>(initialOrderAmount);
  const [orderPlatformFee, setOrderPlatformFee] = useState<number | null>(initialPlatformFee);
  const [orderDepositFee, setOrderDepositFee] = useState<number | null>(initialDepositFee);
  const [orderCouponCode, setOrderCouponCode] = useState<string | null>(initialCouponCode);

  const [wechatQRCodeUrl, setWechatQRCodeUrl] = useState(initialWechatQRCodeUrl ?? "");
  const [alipayQRCodeUrl, setAlipayQRCodeUrl] = useState(initialAlipayQRCodeUrl ?? "");

  const [coupons, setCoupons] = useState<CouponItem[]>([]);
  const [couponsLoaded, setCouponsLoaded] = useState(false);
  const [hasPro, setHasPro] = useState(initialUserBilling?.hasPro ?? false);
  const [selectedCoupon, setSelectedCoupon] = useState<string>("");
  const [useCoupon, setUseCoupon] = useState(true);
  const [isPayDetailsDialogOpen, setIsPayDetailsDialogOpen] = useState(false);

  // 联系手机号与退款信息收集状态
  const [contactPhone, setContactPhone] = useState(initialUserBilling?.phone ?? "");
  const [isPhoneMissing, setIsPhoneMissing] = useState(
    initialUserBilling ? !initialUserBilling.phone : false
  );
  const [refundMethod, setRefundMethod] = useState<"WECHAT" | "ALIPAY">(
    initialUserBilling?.refundMethod ?? "WECHAT"
  );
  const [refundAccount, setRefundAccount] = useState(initialUserBilling?.refundAccount ?? "");
  const [refundRealName, setRefundRealName] = useState(initialUserBilling?.refundRealName ?? "");
  const [refundInputMode, setRefundInputMode] = useState<"account" | "qr">("account");
  const [showOptionalRefundForm, setShowOptionalRefundForm] = useState(false);
  const [isRefundInfoMissing, setIsRefundInfoMissing] = useState(
    initialUserBilling
      ? !initialUserBilling.refundAccount
      : false
  );

  // 自定义优惠券/邀请码状态
  const [customDiscountCode, setCustomDiscountCode] = useState("");

  // 仅当服务端未传入收款码配置时才回退请求 /api/settings
  useEffect(() => {
    if (initialWechatQRCodeUrl !== undefined && initialAlipayQRCodeUrl !== undefined) {
      return;
    }
    const controller = new AbortController();
    fetch("/api/settings", { signal: controller.signal })
      .then((res) => res.json())
      .then((data) => {
        if (data) {
          setWechatQRCodeUrl(data.wechatQRCodeUrl || "");
          setAlipayQRCodeUrl(data.alipayQRCodeUrl || "");
        }
      })
      .catch((err) => {
        if (err instanceof Error && err.name !== "AbortError") {
          console.error(err);
        }
      });
    return () => controller.abort();
  }, [initialWechatQRCodeUrl, initialAlipayQRCodeUrl]);

  // 仅当服务端未传入用户账单信息时才请求 /api/user/profile
  useEffect(() => {
    if (priceAmount <= 0 || initialUserBilling !== undefined) {
      return;
    }
    const controller = new AbortController();
    fetch("/api/user/profile", { signal: controller.signal })
      .then((res) => res.json())
      .then((data) => {
        if (data?.user) {
          setHasPro(
            data.user.role === "ADMIN" ||
              Boolean(data.user.isPro) ||
              data.user.subscriptionStatus === "ACTIVE"
          );
          const userPhone = data.user.phone;
          const userRefundMethod = data.user.refundMethod;
          const userRefundAccount = data.user.refundAccount;
          const userRefundRealName = data.user.refundRealName;

          if (userPhone) setContactPhone(userPhone);
          setIsPhoneMissing(!userPhone);
          if (userRefundMethod) setRefundMethod(userRefundMethod as "WECHAT" | "ALIPAY");
          if (userRefundAccount) setRefundAccount(userRefundAccount);
          if (userRefundRealName) setRefundRealName(userRefundRealName);

          setIsRefundInfoMissing(!userRefundAccount);
        }
      })
      .catch((err) => {
        if (err instanceof Error && err.name !== "AbortError") {
          console.error(err);
        }
      });
    return () => controller.abort();
  }, [priceAmount, initialUserBilling]);

  // 仅在打开付费明细弹窗时按需加载优惠券列表，避免页面加载时多余请求
  const loadCouponsIfNeeded = useCallback(async () => {
    if (couponsLoaded || hasPro || priceAmount <= 0) return;
    try {
      const res = await fetch("/api/coupons");
      const data = await res.json();
      if (data?.coupons) {
        const active = (data.coupons as CouponItem[]).filter((c) => !c.isUsed && !c.isExpired);
        setCoupons(active);
        if (active.length > 0) {
          setSelectedCoupon(active[0].code);
        }
      }
      setCouponsLoaded(true);
    } catch (err) {
      console.error(err);
    }
  }, [couponsLoaded, hasPro, priceAmount]);

  const handleCopyCode = () => {
    if (!orderCode) return;
    void navigator.clipboard.writeText(orderCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleCopyAmount = (amt: number) => {
    void navigator.clipboard.writeText(String(amt));
    setCopiedAmount(true);
    setTimeout(() => setCopiedAmount(false), 2000);
  };

  const handleNotifyPaid = async () => {
    setNotifyingPaid(true);
    try {
      const res = await fetch(`/api/events/${eventId}/reserve/notify`, {
        method: "POST",
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        toast.success(
          data.message || "已通知管理员核对收款，核实后将为您锁定席位！"
        );
      } else {
        toast.error(data.error || "提醒发送失败，请稍后重试");
      }
    } catch {
      toast.error("网络错误，但您的订单已保存，管理员会定期核对");
    } finally {
      setNotifyingPaid(false);
      setIsPayDialogOpen(false);
      router.refresh();
    }
  };

  // Dynamic platform fee calculation aligned with backend
  const basePlatformFee = computeBasePlatformFee(estimatedSpend, serviceFeeRate);
  const requiresPaymentFlow = priceAmount > 0 || basePlatformFee > 0;

  // 确认付款生成订单流程
  const handleConfirmReservation = async () => {
    const cleanPhone = contactPhone.replace(/\D/g, "").trim();
    if (requiresPaymentFlow && isPhoneMissing) {
      if (!/^1[3-9]\d{9}$/.test(cleanPhone)) {
        toast.error("请输入有效的 11 位中国大陆手机号，方便活动前通知和现场联络。");
        return;
      }
    }

    // 退款信息/退款码改为完全可选：仅在用户主动填写时随单保存，不再阻塞报名
    const trimmedRefundAccount = refundAccount.trim();
    const trimmedRefundRealName = refundRealName.trim();
    const hasOptionalRefundInput =
      priceAmount > 0 &&
      isRefundInfoMissing &&
      (trimmedRefundAccount.length > 0 || trimmedRefundRealName.length > 0);

    setLoading(true);
    try {
      // 确定最终使用的券码/邀请码
      let finalCouponCode = null;
      if (!hasPro) {
        if (customDiscountCode.trim().length > 0) {
          finalCouponCode = customDiscountCode.trim();
        } else if (useCoupon && selectedCoupon) {
          finalCouponCode = selectedCoupon;
        }
      }

      const res = await fetch(`/api/events/${eventId}/reserve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          couponCode: finalCouponCode,
          phone: requiresPaymentFlow && isPhoneMissing ? cleanPhone : undefined,
          refundMethod: hasOptionalRefundInput ? refundMethod : undefined,
          refundAccount: hasOptionalRefundInput && trimmedRefundAccount ? trimmedRefundAccount : undefined,
          refundRealName: hasOptionalRefundInput && trimmedRefundRealName ? trimmedRefundRealName : undefined,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        toast.error(data.error || "生成预订订单失败");
        return;
      }

      if (data.order) {
        setOrderCode(data.order.orderCode);
        setOrderAmount(data.order.amount);
        setOrderPlatformFee(data.order.platformFee);
        setOrderDepositFee(data.order.depositFee);
        setOrderCouponCode(data.order.couponCode);

        if (requiresPaymentFlow && isPhoneMissing) {
          setIsPhoneMissing(false);
        }
        if (hasOptionalRefundInput && trimmedRefundAccount) {
          setIsRefundInfoMissing(false);
        }

        setIsAttending(true);
        const nextStatus = (data.attendance?.status as AttendanceStatus) || "PENDING";
        setStatus(nextStatus);
        setIsPayDetailsDialogOpen(false);
        if (nextStatus === "CONFIRMED") {
          toast.success(data.message || "报名成功并锁定席位！");
          router.refresh();
        } else {
          setIsPayDialogOpen(true);
          toast.success("成功生成付款订单，请扫码支付并备注订单码！");
        }
      }
    } catch {
      toast.error("网络错误，请重试");
    } finally {
      setLoading(false);
    }
  };

  const handleToggle = async () => {
    setLoading(true);

    try {
      if (isAttending) {
        // 退出活动
        const action = "leave";
        const res = await fetch(`/api/events/${eventId}/attend`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action }),
        });

        const data = await res.json();

        if (!res.ok) {
          toast.error(data.error || "操作失败");
          return;
        }

        setIsAttending(false);
        setStatus(null);
        setOrderCode(null);
        setOrderAmount(null);
        setOrderPlatformFee(null);
        setOrderDepositFee(null);
        setOrderCouponCode(null);
        toast.success("已成功退出活动");
        router.refresh();
      } else {
        // 加入活动
        if (requiresPaymentFlow && !isFull) {
          void loadCouponsIfNeeded();
          setIsPayDetailsDialogOpen(true);
        } else {
          // 免费活动或满员加入候补
          const action = "join";
          const res = await fetch(`/api/events/${eventId}/attend`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action }),
          });

          const data = await res.json();

          if (!res.ok) {
            toast.error(data.error || "操作失败");
            return;
          }

          setIsAttending(true);
          setStatus(data.attendance.status as AttendanceStatus);
          toast.success(data.attendance.status === "WAITLISTED" ? "已加入候补队列！" : "成功加入活动！");
          router.refresh();
        }
      }
    } catch {
      toast.error("网络错误，请重试");
    } finally {
      setLoading(false);
    }
  };

  const hasAppliedDiscount = hasPro || (coupons.length > 0 && useCoupon) || (customDiscountCode.trim().length > 0);
  const calculatedPlatformFee = hasAppliedDiscount ? 0 : basePlatformFee;
  const calculatedTotalAmount = calculatedPlatformFee + priceAmount;
  const payableAmount = orderAmount ?? calculatedTotalAmount;

  const ctaLabel = (() => {
    if (loading) return isEn ? "Processing..." : "处理中...";
    if (priceAmount > 0 && basePlatformFee > 0) {
      return hasPro
        ? isEn
          ? `Reserve Seat (¥${priceAmount} Refundable Deposit)`
          : `立即报名（Pro免服务费 · 押金 ￥${priceAmount}）`
        : isEn
          ? `Reserve Seat (¥${basePlatformFee} Fee + ¥${priceAmount} Deposit)`
          : `立即报名（服务费 ￥${basePlatformFee} + 押金 ￥${priceAmount}，有券可免服务费）`;
    }
    if (priceAmount > 0) {
      return isEn
        ? `Reserve Seat (¥${priceAmount} Refundable Deposit)`
        : `立即报名（可退押金 ￥${priceAmount}）`;
    }
    if (basePlatformFee > 0) {
      return isEn
        ? `Reserve Seat (¥${basePlatformFee} Service Fee)`
        : `立即报名（服务费 ￥${basePlatformFee}，有券可免）`;
    }
    return isEn ? "Join Free" : "免费加入活动";
  })();

  return (
    <>
      <div className="flex flex-col gap-3 w-full sm:w-auto">
        <div className="flex gap-3">
          {!isAttending ? (
            isFull ? (
              <Button
                onClick={handleToggle}
                disabled={loading}
                variant="outline"
                className="rounded-full px-6 border-[#F0E4E0] hover:bg-[#FFF5F3] text-[#B8A099] font-medium"
              >
                {loading ? "处理中..." : "加入候补"}
              </Button>
            ) : requiresPaymentFlow ? (
              <Button
                onClick={handleToggle}
                disabled={loading}
                className="rounded-full px-6 bg-[#FF2442] hover:bg-[#FF4D63] text-white font-medium shadow-sm transition-transform hover:scale-[1.01]"
              >
                {ctaLabel}
              </Button>
            ) : (
              <Button
                onClick={handleToggle}
                disabled={loading}
                className="rounded-full px-6 bg-[#FF2442] hover:bg-[#FF4D63] text-white font-medium shadow-sm transition-transform hover:scale-[1.01]"
              >
                {ctaLabel}
              </Button>
            )
          ) : (
            <div className="flex gap-3 items-center w-full">
              {status === "PENDING" && (
                <Button
                  onClick={() => setIsPayDialogOpen(true)}
                  className="rounded-full px-6 bg-amber-500 hover:bg-amber-600 text-white font-medium shadow-sm"
                >
                  <QrCode className="w-4 h-4 mr-2" />
                  查看付款二维码
                </Button>
              )}

              <Button
                onClick={handleToggle}
                disabled={loading}
                variant={status === "CONFIRMED" ? "destructive" : "outline"}
                className="rounded-full px-6 font-medium"
              >
                {loading ? "处理中..." : status === "CONFIRMED" ? "退出活动" : status === "WAITLISTED" ? "已候补 · 退出" : "取消申请"}
              </Button>
            </div>
          )}
        </div>

        {/* 待对账合并计费横幅 */}
        {isAttending && status === "PENDING" && orderCode && (
          <div className="p-4 bg-amber-50 border border-amber-200 rounded-2xl text-amber-800 text-[13px] leading-relaxed max-w-md shadow-2xs">
            <div className="flex items-center gap-2 font-semibold mb-1 text-amber-900">
              <ClipboardList className="w-4 h-4 text-amber-600 flex-shrink-0" />
              <span>待核对付款信息</span>
            </div>
            <p className="mb-2 opacity-95">
              您已成功提交报名申请！请扫码支付总金额 <strong className="text-amber-900">￥{orderAmount ?? calculatedTotalAmount}</strong> 并备注专属备注码：
            </p>
            <div className="flex items-center gap-2 bg-amber-100/80 px-3 py-1.5 rounded-lg border border-amber-200/50 w-fit font-mono text-base font-bold text-amber-900 mb-2">
              <span>{orderCode}</span>
              <button onClick={handleCopyCode} className="hover:text-amber-700 p-0.5" title="复制备注码">
                {copied ? <Check className="w-4 h-4 text-green-600" /> : <Copy className="w-4 h-4" />}
              </button>
            </div>
            
            <div className="text-[11px] opacity-80 leading-normal border-t border-amber-200/60 pt-2 space-y-1">
              <div className="flex justify-between">
                <span>• 平台组织服务费：</span>
                <span>
                  {orderPlatformFee === 0 ? (
                    <span className="text-green-600 font-semibold">￥0 (免费券/订阅已抵扣)</span>
                  ) : (
                    `￥${orderPlatformFee ?? calculatedPlatformFee}`
                  )}
                </span>
              </div>
              <div className="flex justify-between">
                <span>• 出席押金 (履约后退回)：</span>
                <span>￥{orderDepositFee ?? priceAmount}</span>
              </div>
            </div>
            
            <p className="text-[10px] opacity-75 leading-tight mt-2.5">
              * 管理员将在核对微信/支付宝转账附言中的备注码后，为您解锁完整活动席位。如有疑问，可联系客服。
            </p>
          </div>
        )}
      </div>

      {/* 弹窗一：确认付费明细弹窗 */}
      <Dialog open={isPayDetailsDialogOpen} onOpenChange={setIsPayDetailsDialogOpen}>
        <DialogContent className="sm:max-w-md max-w-sm rounded-3xl bg-[#FFFAF8] border-0 p-6 shadow-2xl ring-0 max-h-[90vh] overflow-y-auto">
          <DialogHeader className="text-center">
            <DialogTitle className="text-xl font-bold text-[#2D2420] flex items-center justify-center gap-2">
              <ClipboardList className="w-5 h-5 text-[#FF2442]" />
              确认报名付费明细
            </DialogTitle>
            <DialogDescription className="text-xs text-[#B8A099] mt-1">
              饭否聚会双重安全保障机制：组织服务 + 赴约履约押金
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 mt-4">
            {/* 组织费条目 */}
            <div className="bg-white p-4 border border-[#F0E4E0] rounded-2xl flex justify-between items-center shadow-2xs">
              <div>
                <div className="text-sm font-bold text-[#2D2420] flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-amber-500" />
                  第一笔：活动组织服务费
                </div>
                <div className="text-xs text-[#B8A099] mt-1">
                  {hasPro ? (
                    <span className="text-[#07C160] font-semibold">✨ Pro 会员专属订阅，本次免费</span>
                  ) : hasAppliedDiscount ? (
                    "已自动抵扣至免费"
                  ) : (
                    "基础平台运营组织费"
                  )}
                </div>
              </div>
              <div className="text-right">
                {hasAppliedDiscount ? (
                  <span className="text-lg font-extrabold text-[#07C160] flex flex-col items-end">
                    <span>￥0</span>
                    <span className="text-[10px] text-[#B8A099] font-normal line-through">￥{basePlatformFee}</span>
                  </span>
                ) : (
                  <span className="text-lg font-extrabold text-[#2D2420]">￥{basePlatformFee}</span>
                )}
              </div>
            </div>

            {/* 优惠券与邀请码自定义输入框 */}
            {!hasPro && (
              <div className="bg-[#FFF5F3] p-4 rounded-2xl border border-[#F0E4E0] space-y-3.5 shadow-2xs">
                {coupons.length > 0 && (
                  <div className="space-y-2 pb-3 border-b border-[#F0E4E0]/60">
                    <div className="flex items-center justify-between">
                      <Label className="text-xs font-bold text-[#8f7772] flex items-center gap-1.5">
                        <Wallet className="w-3.5 h-3.5 text-[#FF2442]" />
                        使用已有的免费抵扣券
                      </Label>
                      <input
                        type="checkbox"
                        checked={useCoupon}
                        onChange={(e) => {
                          setUseCoupon(e.target.checked);
                          if (e.target.checked) setCustomDiscountCode(""); // 勾选时清空文本输入
                        }}
                        className="h-4 w-4 text-[#FF2442] focus:ring-[#FF2442] border-[#F0E4E0] rounded"
                      />
                    </div>
                    {useCoupon && (
                      <select
                        value={selectedCoupon}
                        onChange={(e) => setSelectedCoupon(e.target.value)}
                        className="w-full bg-white border border-[#F0E4E0] rounded-xl text-xs p-2.5 text-[#2D2420] focus:ring-[#FF2442] focus:border-[#FF2442] font-mono outline-hidden"
                      >
                        {coupons.map((c) => (
                          <option key={c.id} value={c.code}>
                            {c.code} ({c.welcomeText.replace("[专属赠券]", "").trim().slice(0, 16)}...)
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                )}

                <div className="space-y-1.5">
                  <Label className="text-xs font-bold text-[#8f7772] flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-[#FF2442]" />
                    使用好友邀请码或其它抵扣码
                  </Label>
                  <input
                    type="text"
                    value={customDiscountCode}
                    placeholder="输入好友邀请码 (如 HANNY8) 或优惠码"
                    onChange={(e) => {
                      const val = e.target.value.toUpperCase();
                      setCustomDiscountCode(val);
                      if (val.trim()) {
                        setUseCoupon(false); // 正在输入自定义代码时，自动取消已有免费券勾选
                      }
                    }}
                    className="w-full bg-white border border-[#F0E4E0] rounded-xl text-xs p-2.5 text-[#2D2420] focus:ring-[#FF2442] focus:border-[#FF2442] font-mono placeholder:text-[#B8A099]/70 placeholder:font-sans outline-hidden"
                  />
                  {customDiscountCode.trim().length > 0 && (
                    <div className="text-[10px] text-emerald-600 font-semibold flex items-center gap-1 mt-1 transition-all duration-300">
                      <span>✨ 已填入抵扣码，确认预订时将自动验证并抵扣组织费。</span>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* 联系手机号补充表单（仅在缺失手机号时展示） */}
            {requiresPaymentFlow && isPhoneMissing && (
              <div className="bg-[#FFF8F6] p-4 rounded-3xl border border-[#FF2442]/15 space-y-2.5 shadow-2xs">
                <div className="space-y-1">
                  <div className="text-xs font-bold text-[#2D2420] flex items-center gap-1.5">
                    <Smartphone className="w-4 h-4 text-[#FF2442]" />
                    填写联系手机号（必填）
                  </div>
                  <div className="text-[10px] text-[#B8A099] leading-relaxed">
                    用于活动成桌提醒、揭晓餐厅地址与现场联络，严格保密不公开展示。
                  </div>
                </div>
                <input
                  type="tel"
                  inputMode="numeric"
                  maxLength={11}
                  value={contactPhone}
                  placeholder="请输入 11 位中国大陆手机号"
                  onChange={(e) => setContactPhone(e.target.value.replace(/\D/g, "").slice(0, 11))}
                  className="w-full bg-white border border-[#F0E4E0] rounded-xl text-xs p-2.5 text-[#2D2420] placeholder:text-[#B8A099]/70 focus:ring-[#FF2442] focus:border-[#FF2442] outline-hidden"
                />
              </div>
            )}

            {/* 退款信息/退款码（完全选填，默认折叠，绝不卡住报名流程） */}
            {priceAmount > 0 && isRefundInfoMissing && (
              <div className="bg-[#FFF8F6] p-4 rounded-3xl border border-[#F0E4E0] space-y-3 shadow-2xs">
                <div className="flex items-start justify-between gap-2">
                  <div className="space-y-1">
                    <div className="text-xs font-bold text-[#2D2420] flex items-center gap-1.5 flex-wrap">
                      <ClipboardList className="w-4 h-4 text-[#8f7772]" />
                      押金退款码 / 退款账号
                      <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-white border border-[#E8D8D2] text-[#8f7772]">
                        选填 · 可跳过
                      </span>
                    </div>
                    <div className="text-[10px] text-[#8f7772] leading-relaxed">
                      无需现在填写或上传退款码！正常赴约后默认按原支付方式退还 ￥{priceAmount} 押金，您也可随时在「个人中心」补填。
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setShowOptionalRefundForm((prev) => !prev)}
                  className="w-full flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-white border border-[#EADCD7] text-[11px] font-medium text-[#5c4a45] hover:border-[#FF2442]/40 hover:text-[#2D2420] transition-colors"
                >
                  {showOptionalRefundForm ? (
                    <>
                      暂不填写，收起退款信息 <ChevronUp className="w-3.5 h-3.5" />
                    </>
                  ) : (
                    <>
                      顺便提前填写账号或上传退款码（可选） <ChevronDown className="w-3.5 h-3.5" />
                    </>
                  )}
                </button>

                {showOptionalRefundForm && (
                  <div className="space-y-3 pt-1 border-t border-[#F0E4E0]">
                    {/* 微信/支付宝选择标签卡 */}
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setRefundMethod("WECHAT")}
                        className={`flex-1 py-1.5 text-[11px] font-semibold rounded-xl border transition-all ${
                          refundMethod === "WECHAT"
                            ? "bg-[#07C160]/10 border-[#07C160] text-[#07C160]"
                            : "bg-white border-[#F0E4E0] text-[#8f7772] hover:bg-[#FFFAF8]"
                        }`}
                      >
                        微信退款
                      </button>
                      <button
                        type="button"
                        onClick={() => setRefundMethod("ALIPAY")}
                        className={`flex-1 py-1.5 text-[11px] font-semibold rounded-xl border transition-all ${
                          refundMethod === "ALIPAY"
                            ? "bg-[#1677FF]/10 border-[#1677FF] text-[#1677FF]"
                            : "bg-white border-[#F0E4E0] text-[#8f7772] hover:bg-[#FFFAF8]"
                        }`}
                      >
                        支付宝退款
                      </button>
                    </div>

                    {/* 方式切换：填账号 或 上传退款码（均选填） */}
                    <div className="flex gap-1.5 rounded-xl bg-white p-1 border border-[#F0E4E0]">
                      <button
                        type="button"
                        onClick={() => setRefundInputMode("account")}
                        className={`flex-1 py-1 text-[11px] font-medium rounded-lg transition-colors ${
                          refundInputMode === "account"
                            ? "bg-[#FFF0F3] text-[#FF2442] font-semibold"
                            : "text-[#8f7772] hover:text-[#2D2420]"
                        }`}
                      >
                        填微信号 / 支付宝账号
                      </button>
                      <button
                        type="button"
                        onClick={() => setRefundInputMode("qr")}
                        className={`flex-1 py-1 text-[11px] font-medium rounded-lg transition-colors ${
                          refundInputMode === "qr"
                            ? "bg-[#FFF0F3] text-[#FF2442] font-semibold"
                            : "text-[#8f7772] hover:text-[#2D2420]"
                        }`}
                      >
                        上传退款码图片（选填）
                      </button>
                    </div>

                    <div className="space-y-2">
                      {refundInputMode === "account" ? (
                        <div className="space-y-1">
                          <label className="text-[10px] font-semibold text-[#8f7772]">
                            退款账号（选填）
                          </label>
                          <input
                            type="text"
                            value={refundAccount.startsWith("http") ? "" : refundAccount}
                            placeholder={refundMethod === "WECHAT" ? "选填：您的微信号（非昵称）" : "选填：您的支付宝手机号或邮箱"}
                            onChange={(e) => setRefundAccount(e.target.value)}
                            className="w-full bg-white border border-[#F0E4E0] rounded-xl text-xs p-2.5 text-[#2D2420] placeholder:text-[#B8A099]/70 focus:ring-[#FF2442] focus:border-[#FF2442] outline-hidden"
                          />
                        </div>
                      ) : (
                        <div className="space-y-1">
                          <label className="text-[10px] font-semibold text-[#8f7772]">
                            上传收款/退款二维码（选填，不上传也能正常报名）
                          </label>
                          <ImageUpload
                            value={refundAccount.startsWith("http") ? refundAccount : ""}
                            onChange={(url) => setRefundAccount(url)}
                            label="点击上传微信或支付宝收款码（可选）"
                            type="avatar"
                            aspect="square"
                          />
                        </div>
                      )}

                      <div className="space-y-1">
                        <label className="text-[10px] font-semibold text-[#8f7772]">
                          真实姓名（选填）
                        </label>
                        <input
                          type="text"
                          value={refundRealName}
                          placeholder="选填：方便核对退款实名，不填也可直接报名"
                          onChange={(e) => setRefundRealName(e.target.value)}
                          className="w-full bg-white border border-[#F0E4E0] rounded-xl text-xs p-2.5 text-[#2D2420] placeholder:text-[#B8A099]/70 focus:ring-[#FF2442] focus:border-[#FF2442] outline-hidden"
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* 押金服务费条目 */}
            <div className="bg-white p-4 border border-[#F0E4E0] rounded-2xl flex justify-between items-center shadow-2xs">
              <div>
                <div className="text-sm font-bold text-[#2D2420] flex items-center gap-1.5">
                  <Wallet className="w-4 h-4 text-[#FF2442]" />
                  第二笔：出席押金（可全额退还）
                </div>
                <div className="text-xs text-[#B8A099] mt-1">
                  防放鸽子履约保证金，按时赴约后 24–48 小时内转账全额退还（不含餐费）
                </div>
              </div>
              <div className="text-right">
                <span className="text-lg font-extrabold text-[#2D2420]">￥{priceAmount}</span>
              </div>
            </div>

            {/* 总额板块 */}
            <div className="bg-[#FFF0F3] p-4 border border-[#FF2442]/10 rounded-2xl text-center">
              <span className="text-xs text-[#B8A099]">最终合并支付总金额</span>
              <div className="text-3xl font-black text-[#FF2442] mt-0.5">
                ￥{calculatedTotalAmount}
              </div>
              <div className="text-[10px] text-[#B8A099] mt-1.5 flex items-center justify-center gap-1 leading-normal">
                {calculatedPlatformFee === 0 ? (
                  <span>✨ 平台服务费已全额免除，仅需支付可退的出席保证金</span>
                ) : (
                  <span>合并计费：{basePlatformFee}元平台服务费 + {priceAmount}元出席保证金（保证金可退）</span>
                )}
              </div>
              <div className="text-[10px] text-[#8f7772] mt-1 leading-normal">
                提示：报名费与押金均不含吃饭餐费，餐费到店用餐后大家现场 AA 分摊
              </div>
            </div>
          </div>

          <div className="mt-6 flex flex-col gap-2">
            <Button
              onClick={handleConfirmReservation}
              disabled={loading}
              className="w-full rounded-full bg-[#FF2442] hover:bg-[#FF4D63] text-white font-bold py-2.5 shadow-md transition-all active:scale-[0.98]"
            >
              {loading ? "处理中..." : "确认预订并获取付款备注码"}
            </Button>
            <Button
              onClick={() => setIsPayDetailsDialogOpen(false)}
              variant="ghost"
              className="w-full rounded-full text-[#B8A099] hover:text-[#2D2420]"
            >
              取消
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* 弹窗二：扫码转账支付弹窗 */}
      <Dialog open={isPayDialogOpen} onOpenChange={setIsPayDialogOpen}>
        <DialogContent className="sm:max-w-md max-w-sm rounded-3xl bg-[#FFFAF8] border-0 p-6 shadow-2xl ring-0 max-h-[90vh] overflow-y-auto">
          <DialogHeader className="text-center">
            <DialogTitle className="text-xl font-bold text-[#2D2420] flex items-center justify-center gap-2">
              <Wallet className="w-5 h-5 text-[#FF2442]" />
              完成合并款项支付
            </DialogTitle>
            <DialogDescription className="text-xs text-[#B8A099] mt-1">
              就餐现场各自向餐厅付餐费，此处仅支付合并保证金与服务费
            </DialogDescription>
          </DialogHeader>

          <div className="flex flex-col items-center gap-6 mt-4">
            {/* 合并计费细则看板 */}
            <div className="w-full bg-white p-4 border border-[#F0E4E0] rounded-2xl shadow-2xs space-y-2.5">
              <div className="flex justify-between items-center text-xs text-[#B8A099]">
                <span>{isEn ? "Payment Summary" : "费用明细（不含现场餐费 AA）"}</span>
                <div className="flex items-center gap-1.5">
                  <span className="text-lg font-black text-[#FF2442]">
                    {isEn ? `Total: ¥${payableAmount}` : `合计应付：￥${payableAmount}`}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopyAmount(payableAmount)}
                    title="复制金额"
                    className="rounded-md bg-[#fff2ef] px-2 py-0.5 text-[10px] font-medium text-[#ff2442] hover:bg-[#ff2442] hover:text-white transition"
                  >
                    {copiedAmount ? "已复制" : "复制金额"}
                  </button>
                </div>
              </div>
              <div className="border-t border-[#F0E4E0] pt-2 space-y-1 text-xs">
                <div className="flex justify-between text-[#8f7772]">
                  <span>1. 平台组织服务费：</span>
                  <span className="font-semibold text-[#2D2420]">
                    {(orderPlatformFee ?? calculatedPlatformFee) === 0 ? (
                      <span className="text-[#07C160]">￥0 (免费券/Pro已免除)</span>
                    ) : (
                      `￥${orderPlatformFee ?? calculatedPlatformFee}`
                    )}
                  </span>
                </div>
                <div className="flex justify-between text-[#8f7772]">
                  <span>2. 出席押金 (履约后退还)：</span>
                  <span className="font-semibold text-[#2D2420]">￥{orderDepositFee ?? priceAmount}</span>
                </div>
              </div>
              {orderCouponCode && (
                <div className="bg-[#FFF5F3] px-2.5 py-1.5 rounded-lg border border-[#FF2442]/10 text-[10px] text-[#FF2442] flex justify-between font-mono">
                  <span>已锁抵扣券:</span>
                  <span className="font-bold">{orderCouponCode}</span>
                </div>
              )}
            </div>

            {/* 微信/支付宝选择 */}
            <div className="flex justify-center bg-[#FFF5F3] p-1 rounded-full w-full">
              <button
                onClick={() => setActiveQR('wechat')}
                className={`flex-1 py-2 text-xs font-semibold rounded-full transition-all ${activeQR === 'wechat' ? 'bg-[#07C160] text-white' : 'text-[#B8A099] hover:text-[#2D2420]'}`}
              >
                微信支付
              </button>
              <button
                onClick={() => setActiveQR('alipay')}
                className={`flex-1 py-2 text-xs font-semibold rounded-full transition-all ${activeQR === 'alipay' ? 'bg-[#1677FF] text-white' : 'text-[#B8A099] hover:text-[#2D2420]'}`}
              >
                支付宝支付
              </button>
            </div>

            {/* 二维码展示 */}
            <div className="flex justify-center w-full">
              <QRCodeRenderer
                type={activeQR}
                customUrl={activeQR === "wechat" ? wechatQRCodeUrl : alipayQRCodeUrl}
                amount={payableAmount}
                orderCode={orderCode}
                isEn={isEn}
              />
            </div>

            {/* 唯一对账备注码 */}
            <div className="w-full bg-[#FFF0F3] border border-[#FF2442]/10 rounded-2xl p-4 flex flex-col items-center">
              <span className="text-xs text-[#FF2442] font-semibold flex items-center gap-1.5 mb-1.5">
                <ClipboardList className="w-3.5 h-3.5" />
                转账时务必填写此对账备注码
              </span>
              <div className="flex items-center gap-3 bg-white px-4 py-2 border border-[#FF2442]/10 rounded-xl font-mono text-lg font-extrabold text-[#FF2442] shadow-2xs">
                <span>{orderCode}</span>
                <button
                  onClick={handleCopyCode}
                  className="p-1 hover:bg-[#FFFAF8] rounded-md transition-colors"
                >
                  {copied ? (
                    <Check className="w-4 h-4 text-green-600" />
                  ) : (
                    <Copy className="w-4 h-4 text-[#FF2442]" />
                  )}
                </button>
              </div>
              <span className="text-[11px] text-[#B8A099] text-center mt-2 leading-normal">
                为了后台财务对账匹配，请将上方的字符填写至转账的<strong>「留言/附言/备注」</strong>中。
              </span>
            </div>
          </div>

          <div className="mt-6 flex flex-col gap-2">
            <Button
              onClick={() => void handleNotifyPaid()}
              disabled={notifyingPaid}
              className="w-full rounded-full bg-[#FF2442] hover:bg-[#FF4D63] text-white font-semibold py-2.5 flex items-center justify-center gap-1.5"
            >
              <BellRing className="h-4 w-4" />
              {notifyingPaid
                ? "正在通知管理员..."
                : isEn
                  ? "I've Paid — Notify Admin to Verify"
                  : "我已扫码支付，立即通知管理员核对"}
            </Button>
            <Button
              onClick={() => setIsPayDialogOpen(false)}
              variant="ghost"
              className="w-full rounded-full text-[#B8A099] hover:text-[#2D2420]"
            >
              {isEn ? "Pay Later" : "稍后支付"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
