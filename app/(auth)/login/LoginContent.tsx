"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter, useSearchParams } from "next/navigation";
import { signIn } from "next-auth/react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  ArrowRight,
  CalendarCheck,
  Mail,
  MailCheck,
  MapPin,
  Smartphone,
  Sparkles,
  UsersRound,
} from "lucide-react";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { LanguageSwitcher } from "@/components/i18n/LanguageSwitcher";

const PHONE_REGEX = /^1[3-9]\d{9}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function LoginContent({ heroSrc }: { heroSrc: string }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { locale } = useLocale();
  const isEn = locale === "en";
  const errorParam = searchParams.get("error");
  const detailsParam = searchParams.get("details");
  const successParam = searchParams.get("success");
  const nextParam = searchParams.get("next");
  const safeNext = nextParam && /^\/($|[^/\\])/.test(nextParam) ? nextParam : "/dashboard";
  const detailText = detailsParam ? `（${detailsParam}）` : "";
  const initialError = (() => {
    switch (errorParam) {
      case "access_denied":
        return `验证链接已失效或已被使用，请重新发送 ${detailText}`;
      case "otp_expired":
        return `验证链接已过期，请重新发送 ${detailText}`;
      case "exchange_failed":
        return `登录验证失败 ${detailText}`;
      case "missing_code":
      case "missing_bridge_params":
        return "验证链接不完整，请重新发送";
      case "session_failed":
      case "bridge_exception":
        return `会话建立失败 ${detailText}`;
      default:
        return errorParam ? `验证失败 ${detailText || "，请重新登录"}` : "";
    }
  })();

  const [loginMethod, setLoginMethod] = useState<"sms" | "email">("sms");

  // SMS state
  const [phone, setPhone] = useState("");
  const [smsCode, setSmsCode] = useState("");
  const [smsSending, setSmsSending] = useState(false);
  const [countdown, setCountdown] = useState(0);
  const [devCode, setDevCode] = useState("");

  // Email magic-link state
  const [email, setEmail] = useState("");
  const [emailSent, setEmailSent] = useState(false);
  const [sentEmail, setSentEmail] = useState("");
  const [devLoginUrl, setDevLoginUrl] = useState("");

  // Shared state
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(initialError);
  const [success, setSuccess] = useState(successParam ? "邮件已发送，请检查你的邮箱" : "");

  useEffect(() => {
    if (countdown <= 0) return;
    const timer = setInterval(() => {
      setCountdown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [countdown]);

  const handleSendSmsCode = async () => {
    setError("");
    setSuccess("");
    setDevCode("");

    const phoneClean = phone.replace(/[\s-]/g, "").trim();
    if (!PHONE_REGEX.test(phoneClean)) {
      setError("请输入有效的 11 位中国大陆手机号");
      return;
    }

    setSmsSending(true);
    try {
      const response = await fetch("/api/auth/sms/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone: phoneClean }),
      });

      const data = await response.json();
      if (!response.ok) {
        setError(data.error || "发送验证码失败，请稍后重试");
        if (typeof data.retryAfter === "number" && data.retryAfter > 0) {
          setCountdown(data.retryAfter);
        }
        return;
      }

      setPhone(phoneClean);
      setCountdown(typeof data.retryAfter === "number" ? data.retryAfter : 60);
      setSuccess(data.message || "验证码已发送，5 分钟内有效");
      if (data.devCode) {
        setDevCode(data.devCode);
      }
    } catch (err) {
      console.error("Send SMS code error:", err);
      setError("网络错误，请稍后重试");
    } finally {
      setSmsSending(false);
    }
  };

  const handleSmsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSuccess("");

    const phoneClean = phone.replace(/[\s-]/g, "").trim();
    const codeClean = smsCode.trim();

    if (!PHONE_REGEX.test(phoneClean)) {
      setError("请输入有效的 11 位中国大陆手机号");
      return;
    }
    if (!/^\d{4,8}$/.test(codeClean)) {
      setError("请输入 6 位短信验证码");
      return;
    }

    setLoading(true);
    try {
      const result = await signIn("sms", {
        phone: phoneClean,
        code: codeClean,
        redirect: false,
      });

      if (result?.error) {
        setError("验证码错误或已过期，请重新获取");
        return;
      }

      if (result?.ok) {
        router.replace(safeNext);
        router.refresh();
      } else {
        setError("登录失败，请重试");
      }
    } catch (err) {
      console.error("SMS signIn error:", err);
      setError("发生错误，请重试");
    } finally {
      setLoading(false);
    }
  };

  const sendMagicLink = async () => {
    setLoading(true);
    setError("");
    setSuccess("");
    setDevLoginUrl("");
    const emailClean = email.trim().toLowerCase();

    if (!emailClean) {
      setError("请输入邮箱");
      setLoading(false);
      return;
    }

    if (!EMAIL_REGEX.test(emailClean)) {
      setError("请输入有效的邮箱地址");
      setLoading(false);
      return;
    }

    try {
      const response = await fetch("/api/auth/magic-link", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: emailClean,
          ...(nextParam ? { next: nextParam } : {}),
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        setError(data.error || "发送失败，请重试");
        return;
      }

      setEmail(emailClean);
      setSentEmail(emailClean);
      setEmailSent(true);
      if (data.devLoginUrl) {
        setDevLoginUrl(data.devLoginUrl);
      }
      setSuccess("验证链接已发送到你的邮箱，请检查邮件");
    } catch (err) {
      console.error("Magic link error:", err);
      setError("发生错误，请重试");
    } finally {
      setLoading(false);
    }
  };

  const handleMagicLinkSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await sendMagicLink();
  };

  return (
    <div className="min-h-screen bg-[#fff9f7] lg:grid lg:grid-cols-[1.08fr_0.92fr]">
      <div className="relative hidden overflow-hidden bg-[#271f1d] p-10 text-white lg:flex lg:flex-col lg:justify-between xl:p-14">
        <Image
          src={heroSrc}
          alt=""
          fill
          sizes="52vw"
          quality={72}
          preload
          className="object-cover object-[center_48%]"
        />
        <div className="absolute inset-0 bg-[linear-gradient(115deg,rgba(16,9,8,0.78)_0%,rgba(16,9,8,0.36)_48%,rgba(255,36,66,0.16)_100%)]" />
        <div className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/70 via-black/20 to-transparent" />

        <div className="relative z-10 flex items-center justify-between">
          <Link href="/" className="text-2xl font-semibold tracking-tight">饭否</Link>
          <span className="rounded-full border border-white/25 bg-white/10 px-4 py-2 text-xs font-medium text-white/90 backdrop-blur-md">
            Thursday Dinner Club
          </span>
        </div>

        <div className="relative z-10 max-w-2xl pb-4">
          <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-4 py-2 text-sm text-white/90 backdrop-blur-md">
            <Sparkles className="h-4 w-4" />
            每周四晚，6 人一桌
          </div>
          <h1 className="max-w-xl text-6xl font-semibold leading-[0.98] tracking-tight xl:text-7xl">
            把晚餐交给一点未知。
          </h1>
          <p className="mt-6 max-w-lg text-lg leading-8 text-white/82">
            手机号一键验证回到你的城市餐桌。周三完成匹配，周四揭晓餐厅，不做攻略，也不用提前表演自己。
          </p>

          <div className="mt-8 grid max-w-xl grid-cols-3 gap-3">
            {[
              { icon: MapPin, label: "同城入池" },
              { icon: UsersRound, label: "算法组桌" },
              { icon: CalendarCheck, label: "周四赴约" },
            ].map(({ icon: Icon, label }) => (
              <div key={label} className="rounded-lg border border-white/18 bg-white/12 p-4 backdrop-blur-md">
                <Icon className="mb-3 h-5 w-5 text-white" />
                <div className="text-sm font-medium text-white/95">{label}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="flex min-h-screen items-center justify-center px-5 py-10 sm:px-8 lg:min-h-0">
        <div className="w-full max-w-md">
          {loginMethod === "email" && emailSent ? (
            <div className="surface-card rounded-lg p-8 text-center">
              <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-full bg-[#ff2442]/10 text-[#ff2442]">
                <MailCheck className="h-7 w-7" />
              </div>
              <h2 className="text-2xl font-semibold tracking-tight text-[#271f1d]">请查收邮件</h2>
              <p className="mt-3 text-sm leading-6 text-[#9d8580]">验证链接已发送到</p>
              <p className="mt-1 break-all font-semibold text-[#271f1d]">{sentEmail}</p>
              <div className="mt-6 rounded-lg border border-amber-200 bg-amber-50/80 p-4 text-left text-sm leading-6 text-amber-800">
                链接 15 分钟内有效。邮件可能需要 1-3 分钟送达，若未收到，请检查收件箱和垃圾邮件后再重新发送。
              </div>
              {success && (
                <div className="mt-5 rounded-lg border border-green-200 bg-green-50 p-4 text-left text-sm text-green-700">
                  {success}
                </div>
              )}
              {error && (
                <div className="mt-5 rounded-lg border border-red-200 bg-red-50 p-4 text-left text-sm text-red-700">
                  {error}
                </div>
              )}
              {devLoginUrl && (
                <div className="mt-5 p-4 rounded-lg border border-red-200 bg-red-50 text-left">
                  <p className="text-xs font-bold text-red-800 uppercase tracking-wider mb-2">⚙️ 开发环境快捷通道</p>
                  <a
                    href={devLoginUrl}
                    className="block text-center w-full py-2.5 px-4 bg-red-600 hover:bg-red-700 text-white font-medium rounded-lg text-sm transition-colors"
                  >
                    一键登录测试账号 (免邮箱)
                  </a>
                </div>
              )}
              <Button
                onClick={sendMagicLink}
                disabled={loading}
                className="gradient-btn mt-5 h-12 w-full text-white"
              >
                {loading ? "发送中..." : "重新发送验证链接"}
              </Button>
              <Button
                onClick={() => {
                  setEmailSent(false);
                  setSentEmail("");
                  setEmail("");
                  setSuccess("");
                  setDevLoginUrl("");
                }}
                variant="outline"
                className="mt-5 w-full rounded-lg border-[#eadbd6] bg-white"
              >
                使用其他邮箱
              </Button>
            </div>
          ) : (
            <div className="surface-card rounded-lg p-7 shadow-[0_24px_70px_rgba(90,35,30,0.12)] sm:p-9">
              <div className="mb-4 flex items-center justify-between">
                <Link href="/" className="text-xs font-medium text-[#9d8580] hover:text-[#271f1d]">
                  ← {isEn ? "Home" : "返回首页"}
                </Link>
                <LanguageSwitcher compact />
              </div>
              <div className="mb-8 lg:hidden">
                <h1 className="gradient-text text-4xl font-semibold tracking-tight">
                  {isEn ? "Fanfou" : "饭否"}
                </h1>
                <p className="mt-2 text-sm text-[#9d8580]">
                  {isEn
                    ? "Blind Dinners · English Corner · Outdoors"
                    : "每周四晚，一场 6 个人的盲盒晚餐"}
                </p>
              </div>

              <div className="mb-6">
                <div className="mb-4 inline-flex items-center gap-2 rounded-full bg-[#fff0ef] px-3 py-1.5 text-xs font-semibold text-[#ff2442]">
                  <Sparkles className="h-3.5 w-3.5" />
                  {loginMethod === "sms" ? "手机验证码登录" : "Magic link"}
                </div>
                <h2 className="text-3xl font-semibold tracking-tight text-[#271f1d]">
                  欢迎回来
                </h2>
                <p className="mt-2.5 text-sm leading-6 text-[#9d8580]">
                  {loginMethod === "sms"
                    ? "输入手机号获取验证码，未注册手机号验证后将自动创建账号。"
                    : "输入邮箱，我们会发送一封无需密码的登录邮件。"}
                </p>
              </div>

              {/* Login method switch */}
              <div className="mb-6 grid grid-cols-2 gap-1.5 rounded-xl bg-[#fff2ee] p-1">
                <button
                  type="button"
                  onClick={() => {
                    setLoginMethod("sms");
                    setError("");
                    setSuccess("");
                  }}
                  className={`flex items-center justify-center gap-1.5 rounded-lg py-2.5 text-sm font-semibold transition-all ${
                    loginMethod === "sms"
                      ? "bg-white text-[#271f1d] shadow-sm"
                      : "text-[#9d8580] hover:text-[#271f1d]"
                  }`}
                >
                  <Smartphone className="h-4 w-4" />
                  手机号登录
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setLoginMethod("email");
                    setError("");
                    setSuccess("");
                  }}
                  className={`flex items-center justify-center gap-1.5 rounded-lg py-2.5 text-sm font-semibold transition-all ${
                    loginMethod === "email"
                      ? "bg-white text-[#271f1d] shadow-sm"
                      : "text-[#9d8580] hover:text-[#271f1d]"
                  }`}
                >
                  <Mail className="h-4 w-4" />
                  邮箱登录
                </button>
              </div>

              {success && (
                <div className="mb-5 rounded-lg border border-green-200 bg-green-50 p-4 text-sm text-green-700">
                  {success}
                </div>
              )}

              {error && (
                <div className="mb-5 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
                  {error}
                </div>
              )}

              {devCode && loginMethod === "sms" && (
                <div className="mb-5 rounded-lg border border-amber-200 bg-amber-50 p-4 text-left">
                  <p className="text-xs font-bold text-amber-800 uppercase tracking-wider mb-1.5">
                    ⚙️ 开发环境测试验证码
                  </p>
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-mono text-lg font-bold tracking-widest text-amber-900">
                      {devCode}
                    </span>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => setSmsCode(devCode)}
                      className="border-amber-300 bg-white text-amber-900 hover:bg-amber-100"
                    >
                      一键填入
                    </Button>
                  </div>
                </div>
              )}

              {loginMethod === "sms" ? (
                <form onSubmit={handleSmsSubmit} className="space-y-4">
                  <div>
                    <label className="mb-2 block text-sm font-semibold text-[#271f1d]">手机号</label>
                    <div className="flex items-center gap-2">
                      <span className="flex h-12 items-center rounded-lg border border-[#eadbd6] bg-[#fff7f5] px-3 text-sm font-medium text-[#7b635d]">
                        +86
                      </span>
                      <Input
                        type="tel"
                        inputMode="numeric"
                        maxLength={11}
                        value={phone}
                        onChange={(e) => {
                          setPhone(e.target.value.replace(/\D/g, ""));
                          setError("");
                        }}
                        placeholder="请输入 11 位手机号"
                        disabled={loading}
                        autoComplete="tel"
                        className="h-12 flex-1 rounded-lg border-[#eadbd6] bg-white/90 px-4"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="mb-2 block text-sm font-semibold text-[#271f1d]">短信验证码</label>
                    <div className="flex gap-2">
                      <Input
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        value={smsCode}
                        onChange={(e) => {
                          setSmsCode(e.target.value.replace(/\D/g, ""));
                          setError("");
                        }}
                        placeholder="6 位验证码"
                        disabled={loading}
                        autoComplete="one-time-code"
                        className="h-12 flex-1 rounded-lg border-[#eadbd6] bg-white/90 px-4 font-mono tracking-widest"
                      />
                      <Button
                        type="button"
                        variant="outline"
                        onClick={handleSendSmsCode}
                        disabled={smsSending || countdown > 0 || loading}
                        className="h-12 shrink-0 rounded-lg border-[#eadbd6] bg-white px-4 text-sm font-semibold text-[#ff2442] hover:bg-[#fff0ef] disabled:text-[#9d8580]"
                      >
                        {smsSending
                          ? "发送中..."
                          : countdown > 0
                            ? `${countdown}s 后重试`
                            : "获取验证码"}
                      </Button>
                    </div>
                  </div>

                  <Button
                    type="submit"
                    disabled={loading}
                    className="gradient-btn mt-6 h-12 w-full text-white"
                  >
                    {loading ? "验证登录中..." : "立即登录"}
                    {!loading && <ArrowRight className="ml-2 h-4 w-4" />}
                  </Button>
                </form>
              ) : (
                <form onSubmit={handleMagicLinkSubmit} className="space-y-5">
                  <div>
                    <label className="mb-3 block text-sm font-semibold text-[#271f1d]">邮箱</label>
                    <Input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      disabled={loading}
                      className="h-12 rounded-lg border-[#eadbd6] bg-white/90 px-4"
                    />
                  </div>

                  <Button
                    type="submit"
                    disabled={loading}
                    className="gradient-btn mt-6 h-12 w-full text-white"
                  >
                    {loading ? "发送中..." : "发送验证链接"}
                    {!loading && <ArrowRight className="ml-2 h-4 w-4" />}
                  </Button>
                </form>
              )}

              <div className="mt-7 text-center text-sm text-[#9d8580]">
                有好友邀请码？{" "}
                <Link href="/register" className="font-semibold gradient-text hover:opacity-80 transition-opacity">
                  前往注册领免费券
                </Link>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
