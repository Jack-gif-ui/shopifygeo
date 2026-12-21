import { ConfirmationProvider } from "@/components/Confirmation";
import type { Metadata } from "next";
import { Inter } from "next/font/google";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Toaster } from "@/components/ui/sonner";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

export const metadata: Metadata = {
  title: "ShopifyGEO · 增长工作台",
  description: "Shopify 店铺的搜索表现、AI 引用和内容规划",
  robots: { index: false, follow: false },
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="zh-CN" className={inter.variable}>
      <body>
        <TooltipProvider>
          <ConfirmationProvider>{children}</ConfirmationProvider>
        </TooltipProvider>
        <Toaster theme="light" />
      </body>
    </html>
  );
}
