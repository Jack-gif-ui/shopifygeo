import type { Metadata } from "next";
import "@fontsource-variable/inter/index.css";
import "./globals.css";
import "./workspace.css";
import "./library.css";
import "./monitor.css";
import "./traffic.css";
import "./studio.css";
import "./research.css";
import "./impact.css";
import "./audit.css";
import "./gsc.css";
import "./commerce.css";
import "./suggestions.css";
import "./overview.css";
import "./operations.css";
import "./insights.css";
import "./connections.css";
import "./console.css";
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
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
