"use client";
import { demosEnabled } from "@/lib/demos";
import { useConfirm } from "./Confirmation";
import { Checkbox } from "./ui/checkbox";
import { FieldSelect, type Option } from "./FieldSelect";
import { useEffect, useState } from "react";
import {
  ArrowRight,
  ChevronRight,
  ArrowUpRight,
  ListChecks,
  Search,
  ListFilter,
  CheckCheck,
  Download,
  RefreshCw,
  ClipboardList,
} from "lucide-react";
import {
  brief,
  heading,
  priorities,
  sources,
  type Source,
} from "@/lib/suggestions";
import { example } from "@/lib/suggestions-demo";
import { range } from "@/lib/commerce";
import { download } from "@/lib/csv";
import type { suggestions } from "@/lib/server/suggestions";
import { Collapsible } from "radix-ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import type { Task } from "./Plan";

type Data = NonNullable<Awaited<ReturnType<typeof suggestions>>>;
type Item = Data["items"][number];
type Props = {
  id?: string;
  onTasks?: (tasks: Task[]) => void;
  edit?: (task: Task) => void;
};
const links = {
  audit: "#audit",
  commerce: "#commerce",
  gsc: "#gsc",
  monitor: "#monitor",
};
const priorityDots = ["", "bg-dot-urgent", "bg-dot-warning", "bg-dot-info"];

function CoverageStatus({ value }: { value: string }) {
  if (value.startsWith("未绑定")) {
    return <span className="sg-unbound">{value}</span>;
  }

  const days = value.match(/(\d+)\/(\d+) 天/);
  const partial = days && Number(days[1]) < Number(days[2]);
  const tone =
    value.includes("受限") || partial
      ? "bg-dot-warning"
      : /(?:^|· )0[ /]/.test(value)
        ? "bg-muted-foreground/50"
        : "bg-dot-success";
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
      <span aria-hidden className={cn("size-1.5 rounded-full", tone)} />
      {value}
    </span>
  );
}

const keys = Object.keys(sources) as Source[];
const unique = (r: Item) => Array.from(new Set(r.reasons.map((f) => f.source)));
async function request(
  id: string | undefined,
  days: number,
  selected?: string[],
): Promise<Data | null> {
  if (!id) return example(days);
  const res = await fetch("/api/suggestions", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      id,
      days,
      action: selected ? "plan" : "read",
      confirm: !!selected,
      selected,
    }),
  });
  const body = await res.json();
  if (!res.ok) throw Error(body.error || "请求失败，请重试。");
  return body.data;
}
export default function Suggestions({ id, onTasks, edit }: Props) {
  const ask = useConfirm();
  const [data, set] = useState<Data | null>(),
    [busy, wait] = useState(true),
    [error, fail] = useState(""),
    [notice, tell] = useState("");
  const [source, bySource] = useState(""),
    [level, byLevel] = useState(0),
    [stage, byStage] = useState("all"),
    [text, search] = useState("");
  const [picked, pick] = useState<string[]>([]),
    [limit, show] = useState(15);
  const [demo, simulate] = useState<Record<string, string>>({});
  useEffect(() => {
    let active = true;
    const params = new URLSearchParams(
      location.hash.startsWith("#suggestions?")
        ? location.hash.slice("#suggestions?".length)
        : "",
    );
    const requested = Number(params.get("days"));
    search((params.get("url") ?? "").slice(0, 2048));
    request(id, [7, 14, 28].includes(requested) ? requested : 14)
      .then((d) => {
        if (active) set(d);
      })
      .catch(() => {
        if (active) fail("暂时无法读取建议，请刷新重试。");
      })
      .finally(() => {
        if (active) wait(false);
      });
    return () => {
      active = false;
    };
  }, [id]);
  const days = data?.dates.days ?? 14,
    list = data?.items ?? [];
  const planned = (r: Item) => !!r.task || !!demo[r.url];
  const exactUrl = list.some((r) => r.url === text.trim());
  const filtered = list.filter(
    (r) =>
      (!source || unique(r).some((k) => k === source)) &&
      (!level || r.priority === level) &&
      (stage === "all" || (stage === "added") === planned(r)) &&
      (exactUrl
        ? r.url === text.trim()
        : [r.title, r.url, ...r.reasons.flatMap((v) => [v.name, v.proof])].some(
            (v) => v.toLowerCase().includes(text.trim().toLowerCase()),
          )),
  );
  function clear() {
    pick([]);
    show(15);
    tell("");
    fail("");
  }
  function reset() {
    clear();
    bySource("");
    byLevel(0);
    byStage("all");
    search("");
  }
  function merge(items: Item[]) {
    const tasks = items.flatMap((i) => (i.task ? [i.task] : []));
    if (tasks.length) onTasks?.(tasks);
  }
  async function refresh(n: number) {
    wait(true);
    clear();
    try {
      const result = await request(id, n);
      set(result);
      merge(result?.items ?? []);
      tell("已按已保存的数据更新建议。");
    } catch {
      fail("刷新失败，仍显示上次的清单。请稍后重试。");
    } finally {
      wait(false);
    }
  }
  async function plan(chosen: Item[]) {
    if (!data || !chosen.length || busy) return;
    if (!id) {
      simulate({
        ...demo,
        ...Object.fromEntries(chosen.map((r) => [r.url, brief(r, data.dates)])),
      });
      pick([]);
      tell("已模拟加入 " + chosen.length + " 条任务，刷新页面即可清除。");
      return;
    }
    if (
      !(await ask(
        "将 " +
          chosen.length +
          " 条建议保存到本店内容计划？已关联的任务保留原内容，不会发布到 Shopify。",
      ))
    )
      return;
    wait(true);
    fail("");
    tell("");
    try {
      const updated = await request(
        id,
        days,
        chosen.map((i) => i.key),
      );
      set(updated);
      pick([]);
      if (updated) {
        merge(updated.items);
        tell("新增 " + updated.count + " 条任务，已存在的任务保持不变。");
      }
    } catch (e) {
      fail(e instanceof Error ? e.message : "保存失败，请刷新后重试。");
    } finally {
      wait(false);
    }
  }
  function exportCsv() {
    if (!data) return;
    const d = range(data.dates);
    download((id ? "shop" : "heyice-demo") + "-suggestions-" + d.end, [
      [
        "本期开始",
        "本期结束",
        "优先级",
        "网址",
        "页面",
        "状态",
        "来源",
        "首要问题",
        "任务说明",
      ],
      ...filtered.map((r) => [
        d.start,
        d.end,
        "P" + r.priority,
        r.url,
        r.title,
        r.task?.state || (demo[r.url] ? "模拟已加入" : "未加入"),
        unique(r)
          .map((k) => sources[k])
          .join("、"),
        r.reasons[0].name,
        brief(r, data.dates),
      ]),
    ]);
  }
  return (
    <div
      data-ui=""
      className="suggestions grid min-w-0 grid-cols-1 gap-4 text-[13px] text-foreground tabular-nums"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          {!id && (
            <span className="text-xs font-medium text-muted-foreground">
              HEYICE · 模拟数据
            </span>
          )}
          <h1 className="text-xl font-semibold tracking-tight">优化建议</h1>
          <p className="mt-1 text-muted-foreground">
            每页合并为一条建议，按优先级查看依据，再加入内容计划。
          </p>
        </div>
        {demosEnabled && (
          <a
            className="sg-link"
            href={id ? "/heyice/suggestions" : "/#suggestions"}
          >
            {id ? "查看 HeyIce 案例" : "进入工作台"}{" "}
            <ArrowRight className="size-3" />
          </a>
        )}
      </div>
      <div role="status" className="text-xs text-muted-foreground empty:hidden">
        {busy ? "正在核对店铺数据…" : notice}
      </div>
      {error && (
        <div role="alert" className="text-sm text-destructive">
          {error}
        </div>
      )}
      {data === null ? (
        <section className="sg-panel flex flex-col items-center gap-2 py-10 text-center">
          <h2 className="text-sm font-medium">请先连接 Shopify 店铺</h2>
          <p className="text-muted-foreground">
            绑定后即可读取这家店铺已保存的分析记录。
          </p>
          <Button size="sm" variant="outline" asChild>
            <a href="#sources">
              前往店铺管理 <ArrowRight className="size-3" />
            </a>
          </Button>
        </section>
      ) : (
        <section className="sg-panel">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="mr-auto text-sm font-medium">分析范围</h2>
            <label className="sg-label">
              近期数据
              <FieldSelect
                disabled={busy}
                value={days}
                onValueChange={(next) => refresh(Number(next))}
                label="近期数据"
                className="data-[size=default]:h-7"
                options={[7, 14, 28].map((v) => [v, v + " 天"])}
              />
            </label>
            <Button
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={() => refresh(days)}
            >
              <RefreshCw className="size-3.5" />
              刷新建议
            </Button>
          </div>
          {data && (
            <>
              <div className="my-4 grid grid-cols-[repeat(auto-fit,minmax(175px,1fr))] gap-y-3">
                {keys.map((k) => (
                  <div
                    key={k}
                    className="grid justify-items-start gap-1.5 border-l px-4 first:border-0 first:pl-0"
                  >
                    <span className="font-medium">{sources[k]}</span>
                    <div className="flex min-h-[22px] items-center">
                      <CoverageStatus value={data.coverage[k]} />
                    </div>
                    {id && (
                      <a className="sg-link" href={links[k]}>
                        查看{k === "audit" ? "" : " "}
                        {sources[k]} <ArrowUpRight className="size-3" />
                      </a>
                    )}
                  </div>
                ))}
              </div>
              <Collapsible.Root className="border-t pt-3 text-xs text-muted-foreground">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p>
                    GSC 和 GA4 按 {range(data.dates).start} 至 {data.dates.end}{" "}
                    统计。采样与审计截至 {data.today}。刷新只读取本地记录。
                  </p>
                  <Collapsible.Trigger className="sg-link group">
                    <ChevronRight className="size-3 transition-transform group-data-[state=open]:rotate-90" />
                    优先级与数据限制
                    {data.notes.length > 0
                      ? " · " + data.notes.length + " 项提示"
                      : ""}
                  </Collapsible.Trigger>
                </div>
                <Collapsible.Content className="mt-3 space-y-1 rounded-md bg-muted/60 px-3 py-2 leading-5">
                  {data.notes.map((t) => (
                    <p key={t}>{t}</p>
                  ))}
                  <p>
                    P1 包括高优先级技术问题，或至少两个来源分别触发 P2。P2
                    涵盖点击下降、低点击率、同词多页、转化异常、引用变化及需核实的技术问题。P3
                    用于排名机会和一般改进。
                  </p>
                  <p>
                    同级先看技术紧急程度，再按会话、曝光排序。只比较同一问题、地区、平台及采样方式下的有效页面记录。多项现象同时出现，仍需逐项核实原因。
                  </p>
                  <p>
                    同一网址只关联一个建议任务。再次分析会保留已有任务的状态和内容。
                    {!id && "演示任务只保存在当前页面。"}
                  </p>
                </Collapsible.Content>
              </Collapsible.Root>
            </>
          )}
        </section>
      )}
      {data && (
        <section className="sg-panel" aria-labelledby="sg-list">
          <div className="flex flex-wrap items-center gap-3">
            <h2
              id="sg-list"
              className="mr-auto flex items-center gap-2 text-sm font-medium"
            >
              建议清单
              <span className="text-xs font-normal text-muted-foreground tabular-nums">
                {filtered.length} / {list.length} 页
              </span>
            </h2>
            {id ? (
              <a className="sg-link" href="#plan">
                查看内容计划 <ArrowRight className="size-3" />
              </a>
            ) : (
              <small className="text-xs text-muted-foreground">
                仅模拟，不写入店铺
              </small>
            )}
            <Button
              size="sm"
              variant="outline"
              disabled={!filtered.length}
              onClick={exportCsv}
            >
              <Download className="size-3.5" />
              导出 CSV
            </Button>
          </div>
          {data.total > list.length && (
            <p>
              共 {data.total} 个页面，先展示优先级最高的 {list.length}{" "}
              页。筛选和导出仅覆盖这些页面。
            </p>
          )}
          <Tabs
            className="mt-3 min-w-0 gap-3"
            value={String(level)}
            onValueChange={(value) => {
              clear();
              byLevel(Number(value));
            }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex max-w-full overflow-x-auto overflow-y-hidden">
                <TabsList aria-label="建议优先级">
                  {[0, 1, 2, 3].map((i) => (
                    <TabsTrigger
                      key={i}
                      value={String(i)}
                      disabled={busy}
                      onClick={level === i ? clear : undefined}
                      className="flex-none px-2 text-xs text-muted-foreground after:hidden"
                    >
                      {i > 0 && (
                        <span
                          aria-hidden
                          className={cn(
                            "size-1.5 rounded-full",
                            priorityDots[i],
                          )}
                        />
                      )}
                      {i ? "P" + i + " · " + priorities[i - 1] : "全部"}
                      <span className="min-w-4 rounded bg-foreground/5 px-1 text-center text-[11px] leading-4 tabular-nums">
                        {list.filter((r) => !i || r.priority === i).length}
                      </span>
                    </TabsTrigger>
                  ))}
                </TabsList>
              </div>
              <div className="flex items-center gap-1">
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={busy}
                  onClick={() =>
                    pick(
                      picked.length
                        ? []
                        : filtered
                            .slice(0, limit)
                            .filter((r) => !planned(r))
                            .slice(0, 20)
                            .map((r) => r.key),
                    )
                  }
                >
                  <CheckCheck className="size-3.5" />
                  {picked.length ? "取消选择" : "选择可见未加入项"}
                </Button>
                <Button
                  variant="default"
                  size="sm"
                  className="disabled:bg-muted disabled:text-muted-foreground disabled:opacity-100"
                  disabled={busy || !picked.length}
                  onClick={() =>
                    plan(filtered.filter((r) => picked.includes(r.key)))
                  }
                >
                  <ClipboardList className="size-3.5" />
                  {id ? "批量加入计划" : "模拟批量加入"}（{picked.length}）
                </Button>
              </div>
            </div>
            <fieldset
              disabled={busy}
              className="min-w-0 overflow-x-auto pb-0.5"
            >
              <legend className="sr-only">筛选优化建议</legend>
              <div className="sg-filters flex flex-wrap items-center gap-3">
                <label className="sg-label">
                  来源
                  <FieldSelect
                    value={source}
                    onValueChange={(next) => {
                      clear();
                      bySource(next);
                    }}
                    label="来源"
                    className="data-[size=default]:h-7"
                    options={[
                      ["", "全部来源"],
                      ...keys.map((k): Option => [k, sources[k]]),
                    ]}
                  />
                </label>
                <label className="sg-label">
                  任务
                  <FieldSelect
                    value={stage}
                    onValueChange={(next) => {
                      clear();
                      byStage(next);
                    }}
                    label="任务"
                    className="data-[size=default]:h-7"
                    options={[
                      ["all", "全部状态"],
                      ["new", "未加入"],
                      ["added", "已加入"],
                    ]}
                  />
                </label>
                <div className="relative min-w-56 flex-1">
                  <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    className="h-7 rounded-md pl-8 text-[13px]! focus-visible:ring-inset"
                    type="search"
                    aria-label="搜索优化建议"
                    placeholder="搜索页面、关键词或问题"
                    value={text}
                    onChange={(e) => {
                      clear();
                      search(e.target.value);
                    }}
                  />
                </div>
                <Button variant="ghost" size="sm" onClick={reset}>
                  重置
                </Button>
              </div>
            </fieldset>
            <TabsContent
              value={String(level)}
              className="min-w-0 divide-y border-t text-[13px]"
            >
              {picked.length >= 20 && (
                <p className="py-2 text-xs text-muted-foreground">
                  每批最多 20 条。
                </p>
              )}
              {!list.length ? (
                <div className="flex flex-col items-center justify-center gap-2 py-9 text-center">
                  <ListChecks
                    className="mb-1 size-7 text-muted-foreground/60"
                    strokeWidth={1.5}
                  />
                  <h3 className="text-sm font-medium">
                    当前数据未生成优化建议
                  </h3>
                  <p className="text-xs leading-5 text-muted-foreground">
                    检查上方的数据覆盖情况。可以先同步日报，或在站点诊断完成一次技术审计。
                  </p>
                  {id && (
                    <Button
                      variant="default"
                      size="sm"
                      className="mt-2"
                      asChild
                    >
                      <a href="#audit">
                        前往技术审计 <ArrowRight className="size-3" />
                      </a>
                    </Button>
                  )}
                </div>
              ) : !filtered.length ? (
                <p className="flex flex-col items-center gap-2 py-9 text-muted-foreground">
                  <ListFilter className="size-5" />
                  没有符合筛选条件的建议。
                </p>
              ) : null}
              {filtered.slice(0, limit).map((r) => (
                <article
                  key={r.key}
                  className="space-y-2 py-4 wrap-anywhere last:pb-0"
                >
                  <div className="flex flex-wrap items-start gap-3">
                    {!planned(r) && (
                      <Checkbox
                        className="mt-1 size-3.5"
                        checked={picked.includes(r.key)}
                        disabled={
                          busy ||
                          (!picked.includes(r.key) && picked.length >= 20)
                        }
                        aria-label={"选择 " + r.title}
                        onCheckedChange={(checked) =>
                          pick(
                            checked === true
                              ? [...picked, r.key]
                              : picked.filter((k) => k !== r.key),
                          )
                        }
                      />
                    )}
                    <span className="inline-flex items-center gap-1.5 rounded bg-muted px-1.5 py-0.5 text-xs font-medium">
                      <span
                        aria-hidden
                        className={cn(
                          "size-1.5 rounded-full",
                          priorityDots[r.priority],
                        )}
                      />
                      P{r.priority}
                    </span>
                    <div className="min-w-40 flex-1 space-y-1">
                      <h3 className="font-medium">
                        {r.reasons[0].name} · {r.title}
                      </h3>
                      <small className="block font-mono text-xs text-muted-foreground">
                        {r.url}
                      </small>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                        {unique(r).map((k) => (
                          <span key={k} className="rounded border px-1.5">
                            {sources[k]}
                          </span>
                        ))}
                        <span>{r.reasons.length} 项依据</span>
                      </div>
                    </div>
                    {r.task ? (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => edit?.(r.task!)}
                      >
                        {r.task.state} · 查看任务
                      </Button>
                    ) : demo[r.url] ? (
                      <span className="inline-flex items-center gap-1.5 text-xs">
                        <span className="size-1.5 rounded-full bg-dot-success" />
                        模拟已加入
                      </span>
                    ) : (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={busy}
                        onClick={() => plan([r])}
                      >
                        {id ? "加入内容计划" : "模拟加入计划"}
                      </Button>
                    )}
                  </div>
                  <p className="text-muted-foreground">{r.reasons[0].action}</p>
                  <details className="group space-y-2 text-xs leading-5 text-muted-foreground">
                    <summary className="sg-link cursor-pointer list-none">
                      <ChevronRight className="size-3 transition-transform group-open:rotate-90" />{" "}
                      查看依据与处理步骤
                    </summary>
                    <p>{r.why}</p>
                    {r.context.map((c) => (
                      <small className="block text-xs" key={c}>
                        {c}
                      </small>
                    ))}
                    <ol className="list-decimal space-y-2 rounded-md bg-muted/60 py-3 pr-3 pl-7">
                      {r.reasons.map((reason, i) => (
                        <li key={i}>
                          <b>
                            {sources[reason.source]} · {reason.name}
                          </b>
                          <p>{reason.proof}</p>
                          <p>{reason.action}</p>
                        </li>
                      ))}
                    </ol>
                    {id && (
                      <a
                        href={r.url}
                        target="_blank"
                        rel="noreferrer"
                        className="sg-link"
                      >
                        查看店铺页面 <ArrowUpRight className="size-3" />
                      </a>
                    )}
                    {demo[r.url] && (
                      <pre className="overflow-x-auto rounded-md border p-3 font-mono text-xs whitespace-pre-wrap">
                        {demo[r.url]}
                      </pre>
                    )}
                  </details>
                </article>
              ))}
              {filtered.length > limit && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => show(limit + 15)}
                >
                  显示更多建议
                </Button>
              )}
            </TabsContent>
          </Tabs>
        </section>
      )}
    </div>
  );
}
