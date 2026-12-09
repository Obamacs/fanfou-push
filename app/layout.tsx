import type { Metadata, Viewport } from "next";
import { ToastProvider } from "@/components/ui/toast";
import "./globals.css";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fbf7f4" },
    { media: "(prefers-color-scheme: dark)", color: "#18110f" },
  ],
};

export const metadata: Metadata = {
  applicationName: "饭否",
  title: "饭否 · 将陌生人变成朋友",
  description:
    "无需个人简介，无需滑动匹配，无需费心策划。每周四晚 6 人一桌的城市盲盒晚餐，让有趣的人自然相遇。",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "饭否",
  },
  formatDetection: {
    telephone: false,
    email: false,
    address: false,
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="zh-CN"
      className="h-full antialiased scroll-smooth"
      style={{
        fontFamily:
          "'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', 'Noto Sans SC', system-ui, -apple-system, sans-serif",
      }}
    >
      <body className="min-h-full flex flex-col selection:bg-[#ff2442]/15 selection:text-[#1f1715]">
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}
