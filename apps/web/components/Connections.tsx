import type { shopList } from "@/lib/server/directory";
import { ExternalLink, ShoppingBag } from "lucide-react";

type Shop = Awaited<ReturnType<typeof shopList>>[number];
export type GoogleStatus = Shop["google"];

export function shopStatus(shop: Shop) {
  return !shop.connectedAt
    ? "未连接"
    : shop.refreshUntil && shop.refreshUntil.getTime() < Date.now()
      ? "需重新授权"
      : "已连接";
}

export function googleStatus(google: GoogleStatus, selected: boolean) {
  if (!google.authorized) return "未连接";
  if (!google.configured) return "待配置";
  return selected ? "已连接" : "待选择";
}

export function Status({ label, value }: { label?: string; value: string }) {
  return (
    <span
      className={
        "badge " +
        (value === "已连接" ? "connected" : value === "未连接" ? "offline" : "")
      }
    >
      <i />
      {label && label + " "}
      {value}
    </span>
  );
}

export function ShopifyConnection({
  shop,
  busy,
  connect,
  disconnect,
}: {
  shop: Shop;
  busy: boolean;
  connect: () => void;
  disconnect: () => void;
}) {
  const writable = shop.scope
    ?.split(",")
    .some((scope) => scope.trim() === "write_content");
  return (
    <section className="card provider-card" aria-label="Shopify 连接">
      <div className="provider-row">
        <span className="provider-logo shopify-logo">
          <ShoppingBag size={22} aria-hidden="true" />
        </span>
        <div className="provider-title">
          <h2>
            <span translate="no">Shopify</span>{" "}
            <Status value={shopStatus(shop)} />
          </h2>
          <p>
            {shop.connectedAt
              ? writable
                ? "读取商品和博客，可写入文章草稿"
                : "只读访问商品和博客"
              : "授权后可同步商品和博客内容"}
            {shop.syncedAt && (
              <span className="sync-date">
                最近读取{" "}
                <time dateTime={shop.syncedAt.toISOString()}>
                  {shop.syncedAt.toLocaleDateString("zh-CN", {
                    timeZone: "UTC",
                  })}
                </time>
              </span>
            )}
          </p>
        </div>
        <div className="actions">
          <button
            className={shop.connectedAt ? "control" : "primary"}
            disabled={busy}
            onClick={connect}
          >
            {shop.connectedAt ? "重新授权" : "授权 Shopify"}{" "}
            <ExternalLink size={14} aria-hidden="true" />
          </button>
          {shop.connectedAt && (
            <button className="disconnect" disabled={busy} onClick={disconnect}>
              断开 Shopify
            </button>
          )}
        </div>
      </div>
    </section>
  );
}

export function ConnectionBadges({
  shop,
  google,
}: {
  shop: Shop;
  google: GoogleStatus;
}) {
  return (
    <div
      className="connection-badges"
      role="group"
      aria-label={shop.name + " 的数据源"}
    >
      {[
        ["Shopify", shopStatus(shop)],
        ["GSC", googleStatus(google, google.site)],
        ["GA4", googleStatus(google, google.property)],
      ].map(([name, value]) => (
        <Status key={name} label={name} value={value} />
      ))}
    </div>
  );
}

export function ServiceSettings({ shop }: { shop: Shop }) {
  const s = shop.services;
  return (
    <section className="card service-settings">
      <h2>自动采样、搜索与写作设置</h2>
      <p>
        以下服务在服务器的 <code>.env.local</code> 配置并重启生效。店铺名单使用
        myshopify.com 永久域名，多个域名用逗号分隔。密钥只保存在服务器。
      </p>
      <dl>
        <dt>
          AI 引用监测 ·{" "}
          {s.sampling && (s.chat || s.gemini) ? "已启用" : "未启用"}
        </dt>
        <dd>
          ChatGPT 搜索使用 DataForSEO（{s.chat ? "已配置" : "未配置"}），需要
          DATAFORSEO_LOGIN 和 DATAFORSEO_PASSWORD。Gemini、AI Overviews、AI Mode
          使用 SerpApi（{s.gemini ? "已配置" : "未配置"}），需要 SERPAPI_KEY。用
          AI_MONITOR_SHOPS 选择店铺，AI_DAILY_LIMIT 设置每店 24
          小时采样上限（1–100）。失败也占额度，AI 概览可能额外请求一次。
        </dd>
        <dt>
          搜索研究 · {s.research ? "每日上限 " + s.research + " 次" : "未启用"}
        </dt>
        <dd>
          使用 SERPAPI_KEY、SERP_RESEARCH_SHOPS 和
          SERP_DAILY_LIMIT。关闭时仍可手动录入。
        </dd>
        <dt>内容创作 · {s.models.join("、") || "手动写作"}</dt>
        <dd>
          用 STUDIO_AI_SHOPS 选择店铺，配置 OPENAI_API_KEY 和 OPENAI_MODEL，或
          GEMINI_API_KEY 和 GEMINI_MODEL。
        </dd>
        <dt>Shopify 草稿写入 · {s.drafts ? "已启用" : "未启用"}</dt>
        <dd>
          在 SHOPIFY_DRAFT_SHOPS 加入本店并重新授权
          write_content，才能将已审核文章写入草稿。
        </dd>
      </dl>
      <p>
        自动采样会发送问题，搜索和生成也可能产生费用。这里只显示配置状态，不会测试外部接口或启动任务。
      </p>
    </section>
  );
}
