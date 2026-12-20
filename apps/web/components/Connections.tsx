import type { shopList } from "@/lib/server/directory";
import { useState } from "react";
import {
  ExternalLink,
  ShoppingBag,
  Radio,
  Telescope,
  FilePenLine,
  ChevronRight,
} from "lucide-react";

type Shop = Awaited<ReturnType<typeof shopList>>[number];
export type GoogleStatus = Shop["google"];

export function shopStatus(shop: Shop) {
  return !shop.connectedAt
    ? "未连接"
    : shop.refreshUntil && shop.refreshUntil.getTime() < Date.now()
      ? "需重新授权"
      : "已连接";
}

export function googleStatus(google: GoogleStatus, source: "gsc" | "ga") {
  if (!google[source]) return "未连接";
  if (!google.configured) return "待配置";
  return (source === "gsc" ? google.site : google.property)
    ? "已连接"
    : "待选择";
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
        ["GSC", googleStatus(google, "gsc")],
        ["GA4", googleStatus(google, "ga")],
      ].map(([name, value]) => (
        <Status key={name} label={name} value={value} />
      ))}
    </div>
  );
}

export function ServiceSettings({ shop }: { shop: Shop }) {
  const s = shop.services;
  const services = [
    {
      name: "AI 引用监测",
      icon: Radio,
      enabled: s.sampling && (s.chat || s.gemini),
      note: "自动采样",
      description:
        "选择允许自动采样的店铺，并设置每店 24 小时上限（1–100）。失败也计入额度，AI 概览可能额外请求一次。",
      fields: [
        ["店铺与额度", "AI_MONITOR_SHOPS", "AI_DAILY_LIMIT"],
        [
          "ChatGPT 搜索 · DataForSEO" + (s.chat ? " 已配置" : " 未配置"),
          "DATAFORSEO_LOGIN",
          "DATAFORSEO_PASSWORD",
        ],
        [
          "Gemini、AI Overviews、AI Mode · SerpApi" +
            (s.gemini ? " 已配置" : " 未配置"),
          "SERPAPI_KEY",
        ],
      ],
    },
    {
      name: "搜索研究",
      icon: Telescope,
      enabled: !!s.research,
      note: s.research ? "每日上限 " + s.research + " 次" : "支持手动录入",
      description:
        "通过 SerpApi 查询搜索结果。按店铺设置每日查询上限，未启用时仍可手动录入。",
      fields: [
        ["搜索服务", "SERPAPI_KEY"],
        ["店铺与额度", "SERP_RESEARCH_SHOPS", "SERP_DAILY_LIMIT"],
      ],
    },
    {
      name: "内容创作",
      icon: FilePenLine,
      enabled: !!s.models.length,
      note: s.models.join("、") || "手动写作",
      description: "为本店启用 AI 写作，至少配置一个服务商的密钥和模型名称。",
      fields: [
        ["适用店铺", "STUDIO_AI_SHOPS"],
        ["OpenAI", "OPENAI_API_KEY", "OPENAI_MODEL"],
        ["Gemini", "GEMINI_API_KEY", "GEMINI_MODEL"],
      ],
    },
    {
      name: "Shopify 草稿写入",
      icon: ShoppingBag,
      enabled: s.drafts,
      note: "仅限已审核文章",
      description:
        "将本店加入允许写入的名单，再重新授权 Shopify。审核后的文章可保存为草稿，不会自动发布。",
      fields: [
        ["适用店铺", "SHOPIFY_DRAFT_SHOPS"],
        ["Shopify 权限", "write_content"],
      ],
    },
  ];
  const [index, select] = useState(0);
  const service = services[index];
  return (
    <section className="card service-settings service-guide">
      <h2>自动采样、搜索与写作设置</h2>
      <p>
        选择一项服务查看配置要求。此页只显示状态，不会调用外部接口或启动任务。
      </p>
      <div className="service-layout">
        <div role="group" aria-label="选择服务" className="service-list">
          {services.map(({ name, icon: Icon, note, enabled }, i) => (
            <button
              type="button"
              key={name}
              aria-pressed={index === i}
              onClick={() => select(i)}
            >
              <Icon size={19} aria-hidden="true" />
              <span>
                <strong>{name}</strong>
                <small>{note}</small>
              </span>
              <span className={"badge " + (enabled ? "connected" : "offline")}>
                <i />
                {enabled ? "已启用" : "未启用"}
              </span>
              <ChevronRight size={15} aria-hidden="true" />
            </button>
          ))}
        </div>
        <section aria-live="polite" className="service-info">
          <h3>{service.name}</h3>
          <p>{service.description}</p>
          <dl>
            {service.fields.map(([label, ...fields]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>
                  {fields.map((field) => (
                    <code key={field} translate="no">
                      {field}
                    </code>
                  ))}
                </dd>
              </div>
            ))}
          </dl>
          {index === 3 && (
            <a className="link" href="#sources">
              前往 Shopify 授权
            </a>
          )}
        </section>
      </div>
      <p className="service-foot">
        在服务端编辑 <code>.env.local</code> 后重启生效。店铺名单填写{" "}
        <bdi>{shop.domain}</bdi>
        ，多店用逗号分隔。密钥仅保存在服务端。采样会发送问题，搜索和生成也可能产生费用。
      </p>
    </section>
  );
}
