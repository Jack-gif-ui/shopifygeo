import type { TrafficReport } from "@/lib/server/traffic";
import { kinds, labels } from "@/lib/traffic";
import type { shopList } from "@/lib/server/directory";
import { useState } from "react";
import {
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

export type ShopifyControls = {
  shop: Shop;
  busy: boolean;
  connect: () => void;
  disconnect: () => void;
};
type Provider = "shopify" | "gsc" | "ga";
const stamp = new Intl.DateTimeFormat("zh-CN", {
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
});
export function ConnectionConsole({
  shopify,
  report,
  busy,
  authorize,
  children,
}: {
  shopify: ShopifyControls;
  report?: TrafficReport;
  busy: boolean;
  authorize?: (source: "gsc" | "ga") => void;
  children?: React.ReactNode;
}) {
  const { shop } = shopify;
  const [selected, select] = useState<Provider>(
    shop.connectedAt ? "gsc" : "shopify",
  );
  const writable = shop.scope
    ?.split(",")
    .some((s) => s.trim() === "write_content");
  const google = report
    ? {
        ...report.grants,
        configured: report.configured,
        site: !!report.site,
        property: !!report.property,
      }
    : shop.google;
  const sources = [
    {
      key: "shopify",
      name: "Shopify",
      resource: shop.domain,
      status: shopStatus(shop),
      scope: "商品、系列和博客文章",
      description: "读取店铺目录，用于页面诊断、选题和内容复盘。",
    },
    {
      key: "gsc",
      name: "Google Search Console",
      resource: report?.site,
      status: googleStatus(google, "gsc"),
      scope: "曝光、点击与关键词排名",
      description: "选择与本店域名匹配的站点，查看搜索表现和页面收录情况。",
    },
    {
      key: "ga",
      name: "Google Analytics 4",
      resource: report?.label || report?.property,
      status: googleStatus(google, "ga"),
      scope: "访问来源、购买转化与收入",
      description: "选择本店的 GA4 媒体资源，按着陆页核对流量来源和购买收入。",
    },
  ] as const;
  const current = sources.find((s) => s.key === selected)!;
  const last = report?.status?.at ? report.status : null;
  const syncRows = last
    ? kinds.filter((k) => last.ok.includes(k) || last.errors.includes(k))
    : [];
  const when = (key: Provider) => {
    if (key === "shopify")
      return shop.syncedAt ? stamp.format(shop.syncedAt) : null;
    return last &&
      syncRows.some(
        (k) => (k === "ga4") === (key === "ga") && last.ok.includes(k),
      )
      ? stamp.format(new Date(last.at))
      : null;
  };
  return (
    <div className="source-console">
      <div className="source-main">
        <section className="provider-card" aria-label="数据连接">
          <header>
            <h2>数据连接</h2>
            <span>
              {sources.filter((s) => s.status === "已连接").length} / 3 已连接
            </span>
          </header>
          <div className="source-table">
            <div className="source-row source-columns" aria-hidden="true">
              <span>数据源</span>
              <span>状态</span>
              <span>最近同步</span>
              <span>操作</span>
            </div>
            {sources.map(({ key, name, status, resource }) => (
              <div
                key={key}
                className={
                  "source-row" + (key === "shopify" ? "" : " resource")
                }
                data-selected={selected === key}
              >
                <button
                  type="button"
                  className="source-select"
                  aria-pressed={selected === key}
                  aria-controls="source-inspector"
                  onClick={() => select(key)}
                >
                  <span translate="no">{name}</span>
                  {resource && <small translate="no">{resource}</small>}
                </button>
                <Status value={status} />
                <span className="source-stamp">
                  {when(key) ? (
                    <>
                      {" "}
                      <span className="stamp-label">最近同步 </span>
                      {when(key)}
                    </>
                  ) : (
                    <span className="stamp-empty">—</span>
                  )}
                </span>
                <div className="source-actions">
                  {key === "shopify" ? (
                    <>
                      <button
                        className={shop.connectedAt ? "control" : "primary"}
                        disabled={shopify.busy}
                        onClick={shopify.connect}
                      >
                        {shop.connectedAt ? "重新授权" : "授权 Shopify"}
                      </button>
                      {shop.connectedAt && (
                        <button
                          className="disconnect"
                          disabled={shopify.busy}
                          onClick={shopify.disconnect}
                        >
                          断开 Shopify
                        </button>
                      )}
                    </>
                  ) : (
                    <button
                      className={
                        google[key] || selected !== key ? "control" : "primary"
                      }
                      disabled={
                        busy ||
                        !report?.configured ||
                        !report.shopify ||
                        !authorize
                      }
                      onClick={() => authorize?.(key)}
                    >
                      {(google[key] ? "重新授权 " : "连接 ") +
                        (key === "ga" ? "GA" : "GSC")}
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
          <div className="source-origin">
            <span>
              同步范围　
              <bdi translate="no">
                {report?.origin || shop.storefront || shop.domain}
              </bdi>
            </span>
            <a href="#data-check" className="link">
              查看数据核对
            </a>
          </div>
        </section>
        {children}
        {last && (
          <section className="source-history">
            <h2>最近一次 Google 同步</h2>
            <p>
              {last.start} 至 {last.end}
            </p>
            {last.errors.includes("auth") && (
              <p role="alert">授权失效，请重新连接 Google。</p>
            )}
            {syncRows.map((k) => (
              <div key={k}>
                <span>{labels[k]}</span>
                <span>{last.ok.includes(k) ? "已同步" : "同步失败"}</span>
              </div>
            ))}
          </section>
        )}
      </div>
      <section
        id="source-inspector"
        className="source-inspector"
        aria-label="数据源详情"
        aria-live="polite"
      >
        <h2>数据源详情</h2>
        <h3 translate="no">{current.name}</h3>
        <p>{current.description}</p>
        <dl>
          <dt>读取内容</dt>
          <dd>{current.scope}</dd>
          <dt>权限范围</dt>
          <dd>
            {selected === "shopify" && writable
              ? "读取目录、写入文章草稿"
              : "只读"}
          </dd>
          <dt>关联资源</dt>
          <dd translate="no">
            {current.resource ||
              (current.status === "未连接" ? "未连接" : "尚未选择")}
          </dd>
          {selected === "ga" && report?.account && (
            <>
              <dt>Google 账号</dt>
              <dd translate="no">{report.account}</dd>
            </>
          )}
        </dl>
      </section>
    </div>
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
