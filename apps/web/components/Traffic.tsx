"use client";
import { Input } from "./ui/input";
import { useConfirm } from "./Confirmation";
import { DateField } from "./DateField";
import { FieldSelect, type Option } from "./FieldSelect";
import { useEffect, useRef, useState } from "react";
import { ArrowDownToLine, RefreshCw, Settings2, SquarePen } from "lucide-react";
import { Button } from "./ui/button";
import { Card, CardHeader, CardDescription, CardAction } from "./ui/card";
import { Skeleton } from "./ui/skeleton";
import { Reconciliation } from "./Reconciliation";
import {
  ConnectionConsole,
  type ShopifyControls,
  type GoogleStatus,
} from "./Connections";
import { createDraft, type Task } from "./Plan";
import { download } from "@/lib/csv";
import {
  kinds,
  labels,
  recent,
  type Kind,
  type Search,
  type Commerce,
} from "@/lib/traffic";
import type { TrafficReport } from "@/lib/server/traffic";
import type { options } from "@/lib/server/traffic-google";

const fmt = new Intl.NumberFormat("zh-CN", { maximumFractionDigits: 2 });
const num = (value?: number) => (value == null ? "—" : fmt.format(value));
const ratio = (a?: number, b?: number) =>
  a != null && b ? num((100 * a) / b) + "%" : "—";
const when = (d: string) =>
  new Date(d).toLocaleString("zh-CN", {
    dateStyle: "short",
    timeStyle: "short",
  });
type Range = { start: string; end: string };
type Page = TrafficReport["pages"][number];
type Choices = Awaited<ReturnType<typeof options>>;
async function post(
  id: string,
  action: string,
  fields: object,
  signal?: AbortSignal,
) {
  const res = await fetch("/api/traffic", {
    method: "POST",
    body: JSON.stringify({ id, action, ...fields }),
    headers: { "Content-Type": "application/json" },
    signal,
  });
  const data = await res.json();
  if (!res.ok) throw Error(data.error || "未能读取报表。");
  return data;
}
type Props = { id: string; checkData?: boolean } & (
  | { onTask: (t: Task) => void; onConnection?: never; shopify?: never }
  | {
      onTask?: never;
      shopify: ShopifyControls;
      onConnection: (status: GoogleStatus) => void;
    }
);
export function Traffic({
  id,
  onTask,
  onConnection,
  checkData,
  shopify,
}: Props) {
  const ask = useConfirm();
  const [report, set] = useState<TrafficReport>(),
    [dates, change] = useState<Range>(() => recent()),
    [busy, wait] = useState(true),
    [note, tell] = useState("");
  const [choices, list] = useState<Choices>();
  const chooseButton = useRef<HTMLButtonElement>(null);
  const resourceSelect = useRef<HTMLButtonElement>(null);
  const editing = useRef(false);
  useEffect(() => {
    if (choices) resourceSelect.current?.focus();
    else if (editing.current) chooseButton.current?.focus();
    editing.current = !!choices;
  }, [choices]);
  useEffect(() => {
    const c = new AbortController();
    const url = new URL(location.href),
      status = url.searchParams.get("gsc");
    if (status && onConnection) {
      tell(
        status === "ok" && url.searchParams.get("store") === id
          ? "Google 已授权，请核对本店的资源选择。"
          : status === "property"
            ? "账号没有与本店匹配的 Search Console 资源。"
            : status === "cancelled"
              ? "已取消 Google 授权。"
              : "Google 授权未完成，请核对权限与回调后重试。",
      );
      url.searchParams.delete("gsc");
      history.replaceState(null, "", url.href);
    }
    post(id, "read", {}, c.signal)
      .then((r) => {
        set(r);
        change({ start: r.start, end: r.end });
      })
      .catch(() => {
        if (!c.signal.aborted) tell("读取失败，请刷新重试。");
      })
      .finally(() => {
        if (!c.signal.aborted) wait(false);
      });
    return () => c.abort();
  }, [id]);
  useEffect(() => {
    if (onConnection && report)
      onConnection({
        ...report.grants,
        site: !!report.site,
        property: !!report.property,
        configured: report.configured,
      });
  }, [report, onConnection]);
  async function run(action: string, fields: object = {}) {
    if (busy) return;
    wait(true);
    tell("");
    try {
      const result = await post(id, action, {
        ...(action === "read" || action === "sync"
          ? dates
          : { start: report?.start, end: report?.end }),
        ...fields,
      });
      if (action === "connect") {
        location.assign(result.url);
        return;
      }
      if (action === "options") {
        list(result);
        return;
      }
      set(result);
      change({ start: result.start, end: result.end });
      list(undefined);
      if (action === "sync")
        tell(
          result.status?.errors?.length
            ? "同步未全部完成，请查看下方记录。"
            : "所选日期同步完成。",
        );
      if (action === "fillGap") tell("已补齐所选日期，请核对最新日报。");
      if (action === "select")
        tell("已保存资源。请到流量归因同步所选日期，按需启用每日同步。");
      if (action === "disconnect") tell("本店已断开 Google，每日同步已停止。");
    } catch (e) {
      tell(e instanceof Error ? e.message : "请稍后重试。");
    } finally {
      wait(false);
    }
  }
  const r = report;
  if (!r) {
    const message = (
      <div className="card inner" role="status">
        {busy ? "正在读取本店报表…" : note}
        {!busy && (
          <button className="link" onClick={() => run("read")}>
            重试
          </button>
        )}
      </div>
    );
    return shopify && !checkData ? (
      <ConnectionConsole busy={busy} shopify={shopify}>
        <div role="status" className="rounded-lg border bg-background p-5">
          {busy ? (
            <>
              <span className="sr-only">正在读取本店报表…</span>
              <Skeleton className="h-4 w-32" />
              <Skeleton className="mt-3 h-3 w-1/3" />
            </>
          ) : (
            <>
              {note}{" "}
              <Button variant="link" onClick={() => run("read")}>
                重试
              </Button>
            </>
          )}
        </div>
      </ConnectionConsole>
    ) : (
      message
    );
  }
  const ready = !!(
    r.configured &&
    r.shopify &&
    r.authorized &&
    (r.site || r.property)
  );
  if (onConnection) {
    const google = {
      ...r.grants,
      configured: r.configured,
      site: !!r.site,
      property: !!r.property,
    };
    const canChoose = r.grants.gsc || r.grants.ga;
    const resourceBlocked =
      !!choices &&
      ((choices.ga === null && !!r.property) ||
        (choices.search === null && !!r.site));
    return (
      <section
        className={checkData ? "traffic" : "grid min-w-0 grid-cols-1 gap-4"}
        aria-label="Google 数据源"
        aria-busy={busy}
      >
        {note && (
          <div
            role="status"
            aria-live="polite"
            className="rounded-lg border bg-background px-5 py-3 text-[13px]"
          >
            {note}
          </div>
        )}
        <div hidden={checkData}>
          <ConnectionConsole
            report={r}
            hidden={checkData}
            busy={busy}
            shopify={shopify}
            authorize={async (source) => {
              const name = source === "ga" ? "GA" : "GSC";
              if (
                (google[source] || r.next) &&
                !(await ask(
                  "授权后将暂停每日同步，请核对 " +
                    name +
                    " 的资源。另一项绑定会保留。继续吗？",
                ))
              )
                return;
              void run("connect", { source });
            }}
          >
            <Card className="gap-0 rounded-lg border py-0 ring-0">
              <CardHeader className="grid-cols-[minmax(0,1fr)_auto] gap-1.5 px-5 py-4">
                <h2 className="text-sm font-medium">Google 数据源</h2>
                <CardDescription className="col-start-1 text-[13px]">
                  {!r.shopify
                    ? "请先授权 Shopify，再连接 Google。"
                    : r.authorized
                      ? r.next
                        ? "每日同步已开启"
                        : "手动同步"
                      : r.configured
                        ? "GSC 和 GA 可分别授权，均只申请只读权限。"
                        : "等待配置 Google OAuth"}
                </CardDescription>
                {canChoose && !choices && (
                  <CardAction className="self-center">
                    <Button
                      ref={chooseButton}
                      className="text-[13px]"
                      variant={
                        r.configured &&
                        ((google.ga && !r.property) || (google.gsc && !r.site))
                          ? "default"
                          : "outline"
                      }
                      disabled={busy || !r.configured}
                      onClick={() => run("options")}
                    >
                      选择数据资源
                    </Button>
                  </CardAction>
                )}
              </CardHeader>
              <div
                id="tr-settings"
                className="grid gap-3 border-t px-5 py-4 text-[13px] empty:hidden"
              >
                {!r.configured && (
                  <p className="text-muted-foreground">
                    服务端尚未配置 Google OAuth。回调地址为{" "}
                    <code className="break-all font-mono text-xs">
                      {r.callback}
                    </code>
                    。也可从
                    <a href="#catalog" className="text-primary hover:underline">
                      页面诊断
                    </a>
                    导入 GSC 网页 CSV，选择相同日期查看。
                  </p>
                )}
                {!choices && r.authorized && (
                  <div className="flex items-center justify-between">
                    <Button
                      className="text-[13px]"
                      variant="outline"
                      disabled={busy || (!ready && !r.next) || r.running}
                      onClick={() => run("schedule", { enabled: !r.next })}
                    >
                      {r.next ? "停止每日同步" : "开启每日同步"}
                    </Button>
                    <Button
                      className="text-[13px] text-destructive hover:text-destructive"
                      variant="ghost"
                      disabled={busy}
                      onClick={async () => {
                        if (
                          await ask(
                            "断开本店全部 Google 连接（GSC 和 GA4）并停止同步？日报将保留，重新关联相同资源后可见。",
                          )
                        )
                          run("disconnect");
                      }}
                    >
                      断开 Google
                    </Button>
                  </div>
                )}
                {choices && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const data = new FormData(e.currentTarget);
                      const site = String(data.get("site") ?? "");
                      const property = String(data.get("property") ?? "");
                      if (!site && !property) {
                        tell("请至少选择一个站点或媒体资源。");
                        resourceSelect.current?.focus();
                        return;
                      }
                      if (
                        (site &&
                          !choices.search?.some((o) => o.value === site)) ||
                        (property &&
                          !choices.ga?.some((o) => o.value === property))
                      ) {
                        tell("原资源不可用，请重新选择或明确选择暂不接入。");
                        return;
                      }
                      run("select", { site, property });
                    }}
                  >
                    <fieldset
                      disabled={busy}
                      className="flex min-w-0 items-end gap-3"
                    >
                      <legend className="mb-3 text-xs text-muted-foreground">
                        选择本店资源，保存后会暂停每日同步
                      </legend>
                      {resourceBlocked && (
                        <p role="alert">
                          部分已绑定资源读取失败。请取消并重试，原绑定已保留。
                        </p>
                      )}
                      {(["search", "ga"] as const).map(
                        (key, i) =>
                          (i ? google.ga : google.gsc) && (
                            <label
                              className="grid min-w-0 flex-1 gap-1.5"
                              key={key}
                            >
                              {i ? "GA4 媒体资源" : "Search Console 站点"}
                              <FieldSelect
                                className="h-8 min-w-0 rounded-md border border-input bg-background px-2 font-mono text-xs"
                                ref={
                                  i && google.gsc ? undefined : resourceSelect
                                }
                                name={i ? "property" : "site"}
                                defaultValue={(i ? r.property : r.site) ?? ""}
                                label={
                                  i ? "GA4 媒体资源" : "Search Console 站点"
                                }
                                options={[
                                  ...((i ? r.property : r.site) &&
                                  !choices[key]?.some(
                                    (o) =>
                                      o.value === (i ? r.property : r.site),
                                  )
                                    ? [
                                        [
                                          (i ? r.property : r.site) ?? "",
                                          "原资源不可用，请重新选择",
                                        ] as Option,
                                      ]
                                    : []),
                                  [
                                    "",
                                    choices[key] === null
                                      ? "读取失败，请检查 API 和权限"
                                      : choices[key]?.length
                                        ? "暂不接入"
                                        : "无可用资源",
                                  ],
                                  ...(choices[key]?.map((o): Option => [
                                    o.value,
                                    o.label,
                                  ]) ?? []),
                                ]}
                              />
                            </label>
                          ),
                      )}
                      <Button
                        className="text-[13px]"
                        disabled={
                          resourceBlocked ||
                          (!choices.ga?.length && !choices.search?.length)
                        }
                      >
                        {busy ? "正在保存…" : "保存资源"}
                      </Button>
                      <Button
                        type="button"
                        className="text-[13px]"
                        variant="outline"
                        onClick={() => {
                          list(undefined);
                          tell("");
                        }}
                      >
                        取消
                      </Button>
                    </fieldset>
                  </form>
                )}
                {r.authorized && (
                  <p className="text-xs text-muted-foreground">
                    每日同步需要工作台服务运行，自动更新截至 3 天前的 7 天。
                    {r.next && "下次运行预计在 " + when(r.next)}
                  </p>
                )}
              </div>
            </Card>
          </ConnectionConsole>
        </div>
        <div hidden={!checkData}>
          <Reconciliation
            key={JSON.stringify([id, r.origin, r.site, r.property])}
            report={r}
            ready={ready}
            busy={busy}
            run={run}
          />
        </div>
      </section>
    );
  }
  const stats = r.totals;
  const changed = r.start !== dates.start || r.end !== dates.end;
  const coverage = (k: Kind) =>
    r.csv.includes(k)
      ? "整期 CSV"
      : r.trend.filter((v) => v.kind === k).length +
        " / " +
        r.dates.length +
        " 天已同步";
  const last = r.status?.at ? r.status : null;
  const money = (n?: number) =>
    r.currency && n != null ? r.currency + " " + num(n) : "—";
  return (
    <section className="traffic" aria-label="搜索与流量归因" aria-busy={busy}>
      <form
        className="tr-flex tr-filter"
        onSubmit={(e) => {
          e.preventDefault();
          run("read");
        }}
      >
        <fieldset disabled={busy} className="tr-flex">
          <legend className="sr-only">报表日期范围，最多 31 天</legend>

          {(["start", "end"] as const).map((k, i) => (
            <label key={k}>
              {i ? "至" : "从"}
              <DateField
                label={i ? "结束日期" : "开始日期"}
                value={dates[k]}
                max={new Date().toISOString().slice(0, 10)}
                onValueChange={(next) => change({ ...dates, [k]: next })}
              />
            </label>
          ))}
          <Button variant="outline" className="control">
            查看
          </Button>
          {[7, 28].map((n) => (
            <button
              type="button"
              key={n}
              className="link"
              onClick={() => run("read", recent(new Date(), n))}
            >
              近 {n} 天
            </button>
          ))}
        </fieldset>
        <Button
          type="button"
          className="primary"
          disabled={!ready || busy || r.running || changed}
          onClick={() => run("sync")}
        >
          <RefreshCw size={15} />
          {r.running ? "正在同步" : busy ? "处理中…" : "同步所选日期"}
        </Button>
      </form>
      {changed && <p>日期尚未应用。点击「查看」更新报表。</p>}
      {note && (
        <div role="status" className="notice">
          {note}
        </div>
      )}
      <div className="tr-flex">
        <a className="link" href="#sources">
          <Settings2 size={15} />
          管理数据源
        </a>
        <span className="tr-muted">
          {r.next ? "每日同步已开启" : "手动同步"}
        </span>
      </div>
      {last && (
        <div
          className={last.errors.length ? "notice" : "tr-muted"}
          role="status"
        >
          最近尝试 {when(last.at)} · {last.start} 至 {last.end}　
          {last.errors.length
            ? "同步失败，保留上次数据 · " +
              last.errors
                .map((k) => labels[k as Kind] ?? "Google 授权")
                .join("、")
            : "同步成功"}
        </div>
      )}
      <div className="tr-kpis">
        {[
          [
            "搜索点击",
            num(stats.overall?.clicks),
            num(stats.overall?.impressions) + " 次曝光",
            coverage("overall"),
          ],
          [
            "其中 · AI 搜索点击",
            num(stats.generativeAi?.clicks),
            num(stats.generativeAi?.impressions) + " 次曝光",
            coverage("generativeAi"),
          ],
          [
            "可识别 AI 会话",
            num(stats.ai?.sessions),
            "全部会话 " + num(stats.ga4?.sessions),
            coverage("ga4"),
          ],
          [
            "AI 来源购买收入",
            money(stats.ai?.revenue),
            "购买 " + num(stats.ai?.purchases) + " 次",
            "按 GA4 会话来源",
          ],
        ].map(([title, value, sub, detail]) => (
          <article className="card" key={title}>
            <h2>{title}</h2>
            <strong>{value}</strong>
            <span>{sub}</span>
            <small>{detail}</small>
          </article>
        ))}
      </div>
      <p className="tr-muted">
        {r.start} 至 {r.end} · 快捷日期预留 3 天处理时间。
        {!r.trend.length
          ? "暂无搜索或流量报表。可在店铺管理中连接数据源。"
          : "仅汇总已有记录，缺少数据用 — 表示。"}
        {r.trend.some((t) => t.limited) &&
          " GA4 可能存在抽样、隐私阈值或合并行。"}
        {stats.ga4 && !r.currency && " 币种缺失或不一致，已隐藏收入。"}
      </p>
      <Report r={r} onTask={onTask} />
    </section>
  );
}

const modes = ["页面效果", "流量来源", "搜索关键词", "每日明细"] as const;
type Cell = string | number | undefined;
type Line = { cells: Cell[]; page?: Page };
const search = (s?: Search) => [
  s?.impressions,
  s?.clicks,
  ratio(s?.clicks, s?.impressions),
  s?.position,
];
function Report({
  r,
  onTask,
}: {
  r: TrafficReport;
  onTask: (t: Task) => void;
}) {
  const [mode, pick] = useState<(typeof modes)[number]>(modes[0]),
    [filter, query] = useState(""),
    [landing, focusPage] = useState(""),
    [limit, more] = useState(30);
  const cash = (s?: Commerce) => (r.currency ? s?.revenue : undefined);
  const income = "购买收入" + (r.currency ? " · " + r.currency : "");
  const commerce = (s?: Commerce) => [
    s?.sessions,
    s?.engaged,
    ratio(s?.engaged, s?.sessions),
    s?.events,
    s?.purchases,
    cash(s),
  ];
  const ga = ["会话", "互动会话", "互动率", "关键事件", "购买次数", income];
  const gsc = ["曝光", "点击", "CTR", "平均排名"];
  const groups = new Map(r.trend.map((t) => [t.day + t.kind, t]));
  const views: Record<
    typeof mode,
    { headers: string[]; lines: () => Line[]; hint: string }
  > = {
    页面效果: {
      headers: [
        "落地页",
        ...gsc,
        "AI 曝光",
        "AI 点击",
        "自动引用",
        "人工引用",
        "AI 会话",
        "AI 购买",
        "AI " + income,
        ...ga,
      ],
      lines: () =>
        r.pages.map((p) => ({
          page: p,
          cells: [
            p.url || "落地页未知",
            ...search(p.overall),
            p.generativeAi?.impressions,
            p.generativeAi?.clicks,
            p.apiCitations,
            p.manualCitations,
            p.ai?.sessions,
            p.ai?.purchases,
            cash(p.ai),
            ...commerce(p.ga4),
          ],
        })),
      hint: !r.valid
        ? "按网址匹配店铺页面。该时段暂无有效采样，引用次数留空。"
        : "有效回答 " +
          r.valid +
          " 条，引用本站 " +
          num(r.totals.citations) +
          " 条，其中人工录入 " +
          r.manual +
          " 条。引用与购买并列展示，不能据此认定因果。",
    },
    流量来源: {
      headers: ["来源", "媒介", "归类", ...ga],
      lines: () =>
        (landing
          ? (r.pages.find((p) => p.url === landing)?.sources ?? [])
          : r.sources
        ).map((s) => ({
          cells: [
            s.source || "未知",
            s.medium || "未知",
            s.group,
            ...commerce(s.stats),
          ],
        })),
      hint: "按 GA4 会话来源识别 AI。直接访问、来源缺失和合并行归为无法归因。Google 自然搜索不计入 AI 会话。",
    },
    搜索关键词: {
      headers: ["搜索词", ...gsc],
      lines: () => r.keywords.map((q) => ({ cells: [q.term, ...search(q)] })),
      hint: "整体网页搜索的可见关键词。匿名查询和长尾词可能缺失，关键词合计可能低于页面合计。",
    },
    每日明细: {
      headers: ["日期", ...gsc, "AI 曝光", "AI 点击", "访客", "AI 会话", ...ga],
      lines: () =>
        [...r.dates].reverse().map((day) => {
          const all = groups.get(day + "overall"),
            ai = groups.get(day + "generativeAi"),
            ga4 = groups.get(day + "ga4");
          return {
            cells: [
              day,
              ...search(all?.overall),
              ai?.generativeAi?.impressions,
              ai?.generativeAi?.clicks,
              ga4?.users,
              ga4?.ai?.sessions,
              ...commerce(ga4?.ga4),
            ],
          };
        }),
      hint:
        "GSC 按太平洋时间，引用按 UTC，GA4 按媒体资源时区" +
        (r.zones.length ? "（" + r.zones.join("、") + "）" : "") +
        "。访客按日去重。整期 CSV 不拆分至每日。",
    },
  };
  const { headers, lines, hint } = views[mode];
  const entries = lines().filter((l) =>
    [l.page?.title, ...l.cells.slice(0, 3)]
      .join(" ")
      .toLowerCase()
      .includes(filter.toLowerCase().trim()),
  );
  function task(p: Page) {
    onTask({
      ...createDraft(),
      title: ("优化 " + (p.title || p.url)).slice(0, 200),
      url: p.url,
      body: [
        r.start + " 至 " + r.end,
        "搜索点击 " + num(p.overall?.clicks),
        "AI 搜索点击 " + num(p.generativeAi?.clicks),
        "自动采样引用 " + num(p.apiCitations),
        "人工录入引用 " + num(p.manualCitations),
        "可识别 AI 会话 " + num(p.ai?.sessions),
        "购买次数（全部来源） " + num(p.ga4?.purchases),
        "",
        "优化计划",
      ].join("\n"),
    });
  }
  return (
    <section className="card tr-detail">
      <div className="tr-flex tr-toolbar">
        <div className="tr-flex">
          {modes.map((m) => (
            <button
              key={m}
              aria-pressed={mode === m}
              onClick={() => {
                pick(m);
                focusPage("");
                query("");
                more(30);
              }}
            >
              {m}
            </button>
          ))}
        </div>
        <Button
          variant="outline"
          className="control"
          disabled={!entries.length}
          onClick={() =>
            download(mode + "_" + r.start + "_" + r.end, [
              landing ? [...headers, "落地页"] : headers,
              ...entries.map((l) =>
                (landing ? [...l.cells, landing] : l.cells).map((c) => c ?? ""),
              ),
            ])
          }
        >
          <ArrowDownToLine size={15} />
          导出 CSV
        </Button>
      </div>
      {landing && (
        <div className="tr-flex tr-hint">
          <b>当前落地页</b>
          <span>{landing}</span>
          <button
            type="button"
            className="link"
            onClick={() => {
              focusPage("");
              query("");
              more(30);
            }}
          >
            查看全店来源
          </button>
        </div>
      )}
      <div className="tr-flex tr-hint">
        <Input
          className="w-auto max-w-full"
          type="search"
          aria-label={"筛选" + mode}
          placeholder="筛选当前报表"
          value={filter}
          onChange={(e) => {
            query(e.target.value);
            more(30);
          }}
        />
        <span>{entries.length} 条</span>
        <p>{hint}</p>
      </div>
      {entries.length ? (
        <div
          key={mode}
          className="scroll"
          tabIndex={0}
          role="region"
          aria-labelledby="tr-caption"
        >
          <table>
            <caption id="tr-caption" className="sr-only">
              {mode}
            </caption>
            <thead>
              <tr>
                {headers.map((h) => (
                  <th key={h} scope="col">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {entries.slice(0, limit).map(({ cells, page }, i) => (
                <tr key={i}>
                  <th scope="row">
                    {page?.url ? (
                      <>
                        <a
                          href={page.url}
                          title={page.title || page.url}
                          target="_blank"
                          rel="noreferrer"
                        >
                          {page.title || page.url}
                        </a>
                        {page.title && (
                          <small title={page.url}>{page.url}</small>
                        )}
                        {page.sources.length > 0 && (
                          <button
                            className="link"
                            style={{ marginRight: 10 }}
                            onClick={() => {
                              focusPage(page.url);
                              pick("流量来源");
                              query("");
                              more(30);
                            }}
                          >
                            查看来源
                          </button>
                        )}
                        <button
                          className="link"
                          disabled={page.url.length > 2048}
                          onClick={() => task(page)}
                        >
                          <SquarePen size={13} />
                          创建优化任务
                        </button>
                      </>
                    ) : (
                      cells[0]
                    )}
                  </th>
                  {cells.slice(1).map((cell, j) => (
                    <td key={j}>
                      {typeof cell === "string" ? cell : num(cell)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="tr-empty">
          {filter ? "没有匹配的记录。" : "所选时段暂无" + mode + "数据。"}
        </p>
      )}
      {entries.length > limit && (
        <button className="link tr-more" onClick={() => more(limit + 30)}>
          显示更多
        </button>
      )}
    </section>
  );
}
