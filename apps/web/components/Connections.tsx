import type { TrafficReport } from "@/lib/server/traffic";
import { kinds, labels } from "@/lib/traffic";
import type { shopList } from "@/lib/server/directory";
import { useState } from "react";
import {
  ShoppingBag,
  ChartColumn,
  Search,
  ArrowRight,
  Globe,
  Unplug,
  Radio,
  Telescope,
  FilePenLine,
  ChevronRight,
} from "lucide-react";

import { Button } from "./ui/button";
import { Badge } from "./ui/badge";
import { Card, CardHeader, CardFooter } from "./ui/card";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "./ui/sheet";
import {
  Table,
  TableHeader,
  TableHead,
  TableBody,
  TableRow,
  TableCell,
} from "./ui/table";
import { Tooltip, TooltipContent, TooltipTrigger } from "./ui/tooltip";
import { cn } from "@/lib/utils";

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
  hidden = false,
  report,
  busy,
  authorize,
  children,
}: {
  shopify: ShopifyControls;
  hidden?: boolean;
  report?: TrafficReport;
  busy: boolean;
  authorize?: (source: "gsc" | "ga") => void;
  children?: React.ReactNode;
}) {
  const { shop } = shopify;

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
  const connected = sources.filter((s) => s.status === "已连接").length;
  const primary = !shop.connectedAt
    ? "shopify"
    : !google.ga && !google.gsc && report?.configured && report.shopify
      ? "gsc"
      : null;
  const icons = { shopify: ShoppingBag, gsc: Search, ga: ChartColumn };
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
    <div data-ui="" className="grid min-w-0 grid-cols-1 gap-4 text-[13px]">
      <Card
        role="region"
        aria-label="数据连接"
        className="gap-0 rounded-lg border py-0 ring-0"
      >
        <CardHeader className="flex h-14 items-center gap-3 px-5">
          <h2 className="text-sm font-medium">数据连接</h2>
          <span className="text-xs text-muted-foreground">
            {connected} / {sources.length} 已连接
          </span>
          <a
            href="#data-check"
            className="ml-auto inline-flex items-center gap-1 text-[13px] text-primary hover:underline"
          >
            查看数据核对
            <ArrowRight className="size-4" />
          </a>
        </CardHeader>
        <Table
          aria-label="本店数据源"
          className="min-w-[820px] table-fixed border-t"
        >
          <TableHeader>
            <TableRow>
              <TableHead className="w-[29%] pl-5">数据源</TableHead>
              <TableHead className="w-[14%]">连接状态</TableHead>
              <TableHead>关联资源</TableHead>
              <TableHead className="w-[15%]">最近同步</TableHead>
              <TableHead className="w-40 pr-5 text-right">操作</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {sources.map(
              ({ key, name, resource, status, description, scope }) => {
                const Icon = icons[key];
                const synced = when(key);
                return (
                  <TableRow key={key}>
                    <TableCell className="h-16 pl-5">
                      <Sheet key={hidden ? "hidden" : "visible"}>
                        <SheetTrigger asChild>
                          <button
                            type="button"
                            className="group inline-flex items-center gap-3 font-medium hover:text-primary"
                            aria-label={name + " 详情"}
                          >
                            <span className="grid size-8 place-items-center rounded-md border bg-background text-muted-foreground">
                              <Icon className="size-4" />
                            </span>
                            <span translate="no">{name}</span>
                            <ChevronRight className="size-4 text-muted-foreground group-hover:text-primary" />
                          </button>
                        </SheetTrigger>
                        <SheetContent className="gap-0 overflow-y-auto">
                          <SheetHeader className="gap-3 border-b p-6">
                            <Icon className="size-5 text-muted-foreground" />
                            <SheetTitle translate="no">
                              <span className="sr-only">数据源详情 </span>
                              {name}
                            </SheetTitle>
                            <SheetDescription className="text-[13px] leading-6">
                              {description}
                            </SheetDescription>
                          </SheetHeader>
                          <dl className="grid grid-cols-[5rem_1fr] items-baseline gap-x-3 gap-y-5 p-6 text-[13px] [&_dt]:text-muted-foreground [&_dd]:min-w-0">
                            <dt>连接状态</dt>
                            <dd>
                              <SourceStatus value={status} />
                            </dd>
                            <dt>读取内容</dt>
                            <dd>{scope}</dd>
                            <dt>权限范围</dt>
                            <dd>
                              {key === "shopify" && writable
                                ? "读取目录、写入文章草稿"
                                : "只读"}
                            </dd>
                            <dt>关联资源</dt>
                            <dd
                              className="font-mono text-xs break-all"
                              translate="no"
                            >
                              {resource ||
                                (status === "未连接" ? "未连接" : "尚未选择")}
                            </dd>
                            {key === "ga" && report?.account && (
                              <>
                                <dt>Google 账号</dt>
                                <dd className="break-all" translate="no">
                                  {report.account}
                                </dd>
                              </>
                            )}
                            <dt>最近同步</dt>
                            <dd>{synced ?? "暂无成功同步记录"}</dd>
                          </dl>
                        </SheetContent>
                      </Sheet>
                    </TableCell>
                    <TableCell>
                      <SourceStatus value={status} />
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {resource ? (
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <span
                              tabIndex={0}
                              translate="no"
                              className="block truncate font-mono text-xs"
                            >
                              {resource}
                            </span>
                          </TooltipTrigger>
                          <TooltipContent className="font-mono break-all">
                            {resource}
                          </TooltipContent>
                        </Tooltip>
                      ) : status === "待选择" ? (
                        "待选择"
                      ) : (
                        "—"
                      )}
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {synced ?? "—"}
                    </TableCell>
                    <TableCell className="pr-5">
                      <div className="flex items-center justify-end gap-1.5">
                        {key === "shopify" ? (
                          <>
                            {shop.connectedAt && (
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    className="text-muted-foreground hover:bg-destructive/5 hover:text-destructive"
                                    aria-label="断开 Shopify"
                                    disabled={shopify.busy}
                                    onClick={shopify.disconnect}
                                  >
                                    <Unplug className="size-4" />
                                  </Button>
                                </TooltipTrigger>
                                <TooltipContent>断开 Shopify</TooltipContent>
                              </Tooltip>
                            )}
                            <Button
                              className="min-w-24 text-[13px]"
                              variant={primary === key ? "default" : "outline"}
                              disabled={shopify.busy}
                              onClick={shopify.connect}
                            >
                              {shop.connectedAt ? "重新授权" : "授权 Shopify"}
                            </Button>
                          </>
                        ) : (
                          <Button
                            className="min-w-24 text-[13px]"
                            variant={primary === key ? "default" : "outline"}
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
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                );
              },
            )}
          </TableBody>
        </Table>
        <CardFooter className="gap-2 bg-background px-5 py-3 text-xs text-muted-foreground">
          <Globe className="size-4 shrink-0" />
          <span className="shrink-0">同步范围</span>
          <bdi
            translate="no"
            className="truncate font-mono"
            title={report?.origin || shop.storefront || shop.domain}
          >
            {report?.origin || shop.storefront || shop.domain}
          </bdi>
        </CardFooter>
      </Card>
      {children}
      {last && (
        <Card className="gap-0 rounded-lg border py-0 ring-0">
          <CardHeader className="flex items-center justify-between px-5 py-4">
            <h2 className="text-sm font-medium">最近一次 Google 同步</h2>
            <p className="text-xs text-muted-foreground">
              {last.start} 至 {last.end}
            </p>
          </CardHeader>
          {last.errors.includes("auth") && (
            <p role="alert" className="px-5 pb-4 text-destructive">
              授权失效，请重新连接 Google。
            </p>
          )}
          {syncRows.map((k) => (
            <div
              key={k}
              className="flex items-center justify-between border-t px-5 py-2.5 text-[13px]"
            >
              <span>{labels[k]}</span>
              <Badge variant={last.ok.includes(k) ? "success" : "destructive"}>
                {last.ok.includes(k) ? "已同步" : "同步失败"}
              </Badge>
            </div>
          ))}
        </Card>
      )}
    </div>
  );
}

function SourceStatus({ value }: { value: string }) {
  return (
    <Badge
      variant={
        value === "已连接"
          ? "success"
          : value === "未连接"
            ? "neutral"
            : "warning"
      }
      className="h-6 gap-1.5"
    >
      <span
        aria-hidden
        className={cn(
          "size-1.5 rounded-full bg-current",
          value === "未连接" && "opacity-50",
        )}
      />
      {value}
    </Badge>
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
