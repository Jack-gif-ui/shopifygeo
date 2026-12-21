import { Textarea } from "./ui/textarea";
import { Command, CommandInput, CommandList, CommandItem } from "./ui/command";
import { Input } from "./ui/input";
import { Button } from "./ui/button";
import { useConfirm } from "./Confirmation";
import { DateField } from "./DateField";
import { Checkbox } from "./ui/checkbox";
import { FieldSelect, type Option } from "./FieldSelect";
import { useEffect, useState, useRef, type FormEvent } from "react";
import {
  Plus,
  RefreshCw,
  Download,
  ArrowUpRight,
  Radio,
  ChevronDown,
  Trash2,
  SquarePen,
  Play,
  Clock,
  Link2,
} from "lucide-react";
import {
  type Monitor,
  type Board,
  channels,
  markets,
  overview,
  compare,
  provider,
  labels,
  matches,
} from "@/lib/monitor";
import { download } from "@/lib/csv";
import { createDraft, type Task } from "./Plan";

type Run = (action: string, data?: Record<string, unknown>) => Promise<boolean>;
const stamp = (s: string) =>
  new Date(s).toLocaleString("zh-CN", { hour12: false });
const localTime = () =>
  new Date(Date.now() - new Date().getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
function Logo({ name }: { name: string }) {
  return (
    <img
      width={19}
      height={19}
      alt=""
      src={
        name === "ChatGPT"
          ? "/openai.svg"
          : name === "Gemini"
            ? "/gemini-color.svg"
            : "/google-color.svg"
      }
    />
  );
}
function AddressInput({
  pages,
  value,
  change,
  host,
}: {
  pages: Board["pages"];
  value: string;
  change: (next: string) => void;
  host: string;
}) {
  const [open, setOpen] = useState(false);
  const needle = value.trim().toLowerCase();
  const options = open
    ? pages
        .filter(
          (p) =>
            p.url.toLowerCase().includes(needle) ||
            p.title.toLowerCase().includes(needle),
        )
        .slice(0, 20)
    : [];
  return (
    <div className="relative">
      <label htmlFor="watch-target">目标网址</label>
      <Command
        shouldFilter={false}
        label="目标网址"
        className="mt-1 h-auto p-0"
      >
        <CommandInput
          asChild
          required
          placeholder={host + "/products/…"}
          value={value}
          onValueChange={(next) => {
            change(next);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              setOpen(false);
              e.stopPropagation();
            }
            if (e.key === "Enter" && !options.length) e.stopPropagation();
          }}
        >
          <Input
            id="watch-target"
            type="url"
            aria-label="目标网址"
            aria-expanded={options.length > 0}
          />
        </CommandInput>
        <CommandList
          className={
            options.length
              ? "absolute inset-x-0 top-full z-10 mt-1 rounded-md border bg-popover p-1 shadow-md"
              : "hidden"
          }
        >
          {options.map((p) => (
            <CommandItem
              key={p.url}
              value={p.url}
              onMouseDown={(e) => e.preventDefault()}
              onSelect={() => {
                change(p.url);
                setOpen(false);
              }}
            >
              <span className="min-w-0">
                <span className="block truncate">{p.title}</span>
                <span className="block truncate font-mono text-xs text-muted-foreground">
                  {p.url}
                </span>
              </span>
            </CommandItem>
          ))}
        </CommandList>
      </Command>
    </div>
  );
}

function NewQuestion({
  initialTarget,
  data,
  save,
  busy,
}: {
  initialTarget: string;
  data: Board;
  save: Run;
  busy: boolean;
}) {
  const [single, scope] = useState(!!initialTarget);
  const [target, setTarget] = useState(initialTarget);
  const [selected, pick] = useState(
    data.available.length ? data.available : channels,
  );
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const values = Object.fromEntries(new FormData(e.currentTarget));
    await save("create", {
      ...values,
      channels: selected,
      byDomain: !single,
      target,
    });
  }
  return (
    <form className="card watch-create" onSubmit={submit}>
      <h2>新建监测问题</h2>
      <label>
        买家会怎么问？
        <Textarea
          className="field"
          autoFocus
          name="question"
          placeholder="例如 What are the best summer dresses for humid weather?"
          rows={2}
          maxLength={500}
          required
        />
      </label>
      <div className="watch-pair">
        <label>
          目标市场
          <FieldSelect
            className="w-full"
            name="market"
            label="目标市场"
            options={Object.entries(markets).map(([k, v]) => [k, v + " · EN"])}
          />
        </label>
        <label>
          引用判定
          <FieldSelect
            className="w-full"
            value={single ? "page" : "domain"}
            onValueChange={(next) => scope(next === "page")}
            label="引用判定"
            options={[
              ["domain", "本站任一页面"],
              ["page", "指定网址"],
            ]}
          />
        </label>
      </div>
      {single ? (
        <>
          <AddressInput
            pages={data.pages}
            value={target}
            change={setTarget}
            host={data.host}
          />
          {data.pages.length > 0 && (
            <label>
              从已同步目录选择
              <FieldSelect
                className="w-full"
                value={data.pages.some((p) => p.url === target) ? target : ""}
                onValueChange={(next) => setTarget(next)}
                label="从已同步目录选择"
                options={[
                  ["", "选择已有网址"],
                  ...data.pages.map((p): Option => [p.url, p.title]),
                ]}
              />
            </label>
          )}
        </>
      ) : (
        <p>匹配 {data.host} 下的页面，其他子域名单独计算。</p>
      )}
      <fieldset>
        <legend>采样平台</legend>
        <div className="watch-picks">
          {channels.map((n) => (
            <label key={n}>
              <Checkbox
                checked={selected.includes(n)}
                onCheckedChange={(checked) =>
                  pick(
                    checked === true
                      ? [...selected, n]
                      : selected.filter((s) => s !== n),
                  )
                }
              />
              <Logo name={n} />
              {n}
            </label>
          ))}
        </div>
      </fieldset>
      <p>
        Gemini
        使用服务默认地区。保存问题不会发起外部请求。请勿在提问中填写客户信息或密钥。
      </p>
      <Button className="primary" disabled={busy || !selected.length}>
        保存监测问题
      </Button>
    </form>
  );
}

function RecordForm({
  watch,
  run,
  busy,
}: {
  watch: Monitor;
  run: Run;
  busy: boolean;
}) {
  const [empty, noLinks] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const links = String(data.get("links") ?? "")
      .split(/\r?\n/)
      .map((x) => x.trim())
      .filter(Boolean);
    const capturedAt = new Date(String(data.get("time"))).toISOString();
    await run("record", {
      watchId: watch.id,
      channel: data.get("channel"),
      answer: data.get("answer"),
      links,
      capturedAt,
      noSources: empty,
    });
  }
  return (
    <form className="watch-record" onSubmit={submit}>
      <div className="watch-pair">
        <label>
          回答平台
          <FieldSelect
            className="w-full"
            name="channel"
            label="回答平台"
            options={watch.channels.map((c) => [c, c])}
          />
        </label>
        <label>
          采样时间
          <DateField
            label="采样时间"
            name="time"
            withTime
            defaultValue={localTime()}
            max={localTime()}
          />
        </label>
      </div>
      <label>
        回答原文或摘录
        <Textarea
          name="answer"
          className="field"
          rows={3}
          required
          maxLength={30000}
        />
      </label>
      <label>
        回答引用的来源网址
        <Textarea
          name="links"
          className="field"
          rows={3}
          disabled={empty}
          required={!empty}
          placeholder="每行一个完整网址，包含其他网站的引用。请勿粘贴会话分享链接。"
        />
      </label>
      <label className="watch-check">
        <Checkbox
          checked={empty}
          onCheckedChange={(checked) => noLinks(checked === true)}
        />
        已核实回答没有来源链接
      </label>
      <Button className="primary" disabled={busy}>
        保存并匹配引用
      </Button>
    </form>
  );
}
function History({
  watch,
  source,
  run,
  busy,
}: {
  watch: Monitor;
  source: string;
  run: Run;
  busy: boolean;
}) {
  const ask = useConfirm();
  const rows = watch.samples.filter((s) => s.source === source);
  if (!rows.length)
    return (
      <p className="watch-muted">
        暂无{source === "api" ? "自动采样" : "人工录入"}记录。
      </p>
    );
  return (
    <div role="region" aria-label="采样历史" className="watch-history">
      {rows.map((s) => (
        <details key={s.id}>
          <summary>
            <Logo name={s.channel} />
            <b>{s.channel}</b>
            <span className={"watch-status " + s.result}>
              {labels[s.result]}
            </span>
            <small>{compare(watch, s)}</small>
            <time>{stamp(s.capturedAt)}</time>
            <ChevronDown size={15} />
          </summary>
          <div className="watch-body">
            <p>
              {s.source === "api" ? provider(s.channel) : "人工录入"} ·{" "}
              {s.channel === "Gemini" && s.source === "api"
                ? "默认地区"
                : markets[watch.market]}
            </p>
            {s.answer && <blockquote>{s.answer}</blockquote>}
            {s.links.length > 0 && <h3>回答来源 · {s.links.length}</h3>}
            {s.links.map((link) => (
              <a
                key={link}
                target="_blank"
                rel="noopener noreferrer"
                href={link}
              >
                {matches(watch, link) && <b>命中</b>}
                <span>{link}</span>
                <ArrowUpRight size={14} />
              </a>
            ))}
            {s.result === "unknown" && (
              <p>来源字段不完整，本次不计入有效样本。</p>
            )}
            {s.source === "manual" && (
              <button
                className="link error"
                disabled={busy}
                onClick={async () =>
                  (await ask("删除这次人工录入的回答与来源？")) &&
                  run("deleteManual", { watchId: watch.id, sampleId: s.id })
                }
              >
                删除这条记录
              </button>
            )}
          </div>
        </details>
      ))}
    </div>
  );
}
function task(w: Monitor, source: string): Task {
  const last = w.samples.find((s) => s.source === source && s.answer);
  return {
    ...createDraft(),
    title: ("优化回答覆盖 · " + w.question).slice(0, 200),
    url: w.byDomain ? "" : w.target,
    body: [
      "买家问题",
      w.question,
      "监测目标　" + w.target,
      last
        ? [
            last.channel,
            stamp(last.capturedAt),
            labels[last.result],
            last.source === "api" ? "自动采样" : "人工录入",
          ].join(" · ")
        : "",
      ...(last?.links.slice(0, 8) ?? []),
      "\n优化计划",
      "□ 核对现有内容能否直接回答问题",
      "□ 补充商品事实、适用条件与证据",
      "□ 更新后使用相同问题复查引用",
    ]
      .filter(Boolean)
      .join("\n"),
  };
}
async function request(
  id: string,
  action: string,
  data: Record<string, unknown> = {},
): Promise<Board> {
  const res = await fetch("/api/monitor", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...data, id, action }),
  });
  const result = await res.json();
  if (!res.ok) throw Error(result.error || "请求失败，请稍后再试。");
  return result;
}
export function MonitorCenter({
  initialTarget,
  id,
  onTask,
}: {
  initialTarget: string;
  id: string;
  onTask: (task: Task) => void;
}) {
  const ask = useConfirm();
  const [data, set] = useState<Board | null>(null),
    [busy, wait] = useState("read"),
    [error, fail] = useState(""),
    [notice, tell] = useState("");
  const [adding, add] = useState(!!initialTarget),
    [manual, record] = useState(""),
    [source, mode] = useState("api");
  const [term, search] = useState("");
  const top = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let mounted = true;
    request(id, "read")
      .then((d) => {
        if (mounted) {
          set(d);
          if (!d.enabled || !d.available.length) mode("manual");
        }
      })
      .catch(() => {
        if (mounted) fail("监测记录加载失败，请刷新后重试。");
      })
      .finally(() => {
        if (mounted) wait("");
      });
    return () => {
      mounted = false;
    };
  }, [id]);
  const run: Run = async (action, values = {}) => {
    if (busy) return false;
    wait(action);
    fail("");
    tell("");
    try {
      const next = await request(id, action, values);
      set(next);
      if (action === "create") {
        add(false);
        search("");
        tell("问题已保存，可录入回答或配置自动采样。");
      }
      if (action === "record") {
        mode("manual");
        record("");
        tell("已保存，展开记录可核对来源。");
      }
      if (action === "run") {
        mode("api");
        tell("本轮已结束，请查看各平台状态。");
      }
      if (action === "schedule")
        tell(values.on ? "已启用每日采样。" : "已暂停定时采样。");
      if (action === "remove") tell("监测问题已删除。");
      if (action !== "read") top.current?.scrollIntoView({ block: "start" });
      return true;
    } catch (e) {
      fail(e instanceof Error ? e.message : "操作失败。");
      top.current?.scrollIntoView({ block: "start" });
      return false;
    } finally {
      wait("");
    }
  };
  const filtered =
    data?.watches.filter((w) =>
      (w.question + " " + w.target)
        .toLowerCase()
        .includes(term.trim().toLowerCase()),
    ) ?? [];
  const rows = filtered.flatMap((w) =>
    w.samples.filter((s) => s.source === source).map((s) => ({ w, s })),
  );
  function exportData() {
    download("monitor-" + source, [
      [
        "问题",
        "目标",
        "范围",
        "市场",
        "平台",
        "数据来源",
        "时间",
        "判定",
        "变化",
        "回答",
        "来源链接",
      ],
      ...rows.map(({ w, s }) => [
        w.question,
        w.target,
        w.byDomain ? "域名" : "单页",
        s.channel === "Gemini" && source === "api" ? "默认" : markets[w.market],
        s.channel,
        source === "api" ? provider(s.channel) : "人工",
        s.capturedAt,
        labels[s.result],
        compare(w, s),
        s.answer,
        s.links.join("\n"),
      ]),
    ]);
  }
  return (
    <div ref={top} className="watch">
      <div className="watch-bar">
        <div className="watch-modes">
          {[
            ["api", "自动采样"],
            ["manual", "人工录入"],
          ].map(([key, text]) => (
            <button
              key={key}
              aria-pressed={key === source}
              onClick={() => mode(key)}
            >
              {text}
            </button>
          ))}
        </div>
        <div className="actions">
          <Button
            variant="outline"
            className="control"
            onClick={() => run("read")}
            disabled={!!busy}
          >
            <RefreshCw size={15} />
            刷新
          </Button>
          <Button
            variant="outline"
            className="control"
            onClick={exportData}
            disabled={!rows.length}
          >
            <Download size={15} />
            导出
          </Button>
          <Button
            className="primary"
            disabled={!data || !!busy}
            onClick={() => {
              add(!adding);
              record("");
              fail("");
              tell("");
            }}
          >
            {!adding && <Plus size={16} />}
            {adding ? "取消新建" : "新建问题"}
          </Button>
        </div>
      </div>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {(notice || busy) && (
        <div role="status" className="notice good">
          {busy === "run"
            ? "正在采样，平台响应可能需要几分钟。"
            : busy
              ? "处理中…"
              : notice}
        </div>
      )}
      {data && (
        <>
          {adding && (
            <NewQuestion
              initialTarget={initialTarget}
              data={data}
              save={run}
              busy={!!busy}
            />
          )}
          <div className="watch-stats">
            {overview(filtered, source).map((m) => (
              <section className="card" key={m.channel}>
                <h2>
                  <Logo name={m.channel} />
                  {m.channel}
                </h2>
                <strong>
                  {m.valid ? Math.round((100 * m.hits) / m.valid) + "%" : "—"}
                </strong>
                <p>
                  {m.valid
                    ? m.hits + " 次引用 / " + m.valid + " 次有效采样"
                    : m.total
                      ? "暂无有效样本"
                      : "暂无样本"}
                </p>
              </section>
            ))}
          </div>
          <div className="watch-bar">
            <p className="watch-muted">
              {data.enabled
                ? "自动采样 · 已配置 " +
                  data.available.length +
                  " / 4 个平台 · 可用 " +
                  data.remaining +
                  " / " +
                  data.limit
                : "自动采样未启用，可手动录入回答。"}{" "}
              定时任务需服务运行。Gemini
              使用默认地区，其他平台使用英语和所选市场。
            </p>
            <a href="#services" className="link">
              采样设置
            </a>
          </div>
          <section className="card watch-list">
            <div className="watch-bar">
              <h2>
                监测问题 <small>{filtered.length}</small>
              </h2>
              <Input
                type="search"
                className="control"
                placeholder="搜索提问或网址"
                aria-label="搜索提问或网址"
                value={term}
                onChange={(e) => search(e.target.value)}
              />
            </div>
            <p className="watch-muted">
              各平台引用率按当前筛选计算，每个问题取最近 100
              条记录。自动与人工分开统计，不包含 GSC 展示。
            </p>
            {!filtered.length ? (
              <div className="watch-empty">
                <Radio size={28} />
                <h3>
                  {term ? "没有匹配的问题" : "添加买家会向 AI 提出的问题"}
                </h3>
                <p>
                  {term
                    ? "修改关键词或清空搜索。"
                    : "跟踪回答是否引用本站或指定页面，并保留每次回答的来源。"}
                </p>
                {!term && !adding && (
                  <Button
                    variant="outline"
                    className="control"
                    onClick={() => add(true)}
                  >
                    创建第一个监测问题
                  </Button>
                )}
              </div>
            ) : (
              filtered.map((w) => {
                const ready =
                  data.enabled &&
                  w.channels.every((c) => data.available.includes(c)) &&
                  new URL(w.target).host === new URL(data.host).host;
                const confirmRun = (daily: boolean) =>
                  ask(
                    (daily ? "从 24 小时后开始，每天" : "本次") +
                      "将问题发送至 " +
                      [...new Set(w.channels.map(provider))].join("、") +
                      "，每轮采样 " +
                      w.channels.length +
                      " 个平台，可能产生费用。确认继续？",
                  );
                return (
                  <article key={w.id}>
                    <div className="watch-bar">
                      <h3>{w.question}</h3>
                      <button
                        className="icon error"
                        disabled={!!busy || w.running}
                        aria-label="删除监测问题"
                        onClick={async () =>
                          (await ask("删除此问题及全部历史采样？")) &&
                          run("remove", { watchId: w.id })
                        }
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                    <div className="watch-target">
                      <Link2 size={15} />
                      {w.byDomain ? "全站" : "单页"} · {w.target} ·{" "}
                      {markets[w.market]} · EN
                    </div>
                    <p className="watch-muted">{w.channels.join("　·　")}</p>
                    <div className="actions">
                      <Button
                        variant="outline"
                        className="control"
                        disabled={!!busy}
                        onClick={() => {
                          record(manual === w.id ? "" : w.id);
                          add(false);
                          fail("");
                        }}
                      >
                        <Plus size={15} />
                        {manual === w.id ? "取消录入" : "录入回答"}
                      </Button>
                      <Button
                        variant="outline"
                        className="control"
                        disabled={
                          !ready ||
                          !!busy ||
                          w.running ||
                          data.remaining < w.channels.length
                        }
                        onClick={async () =>
                          (await confirmRun(false)) &&
                          run("run", { watchId: w.id, confirm: true })
                        }
                      >
                        <Play size={14} />
                        {w.running ? "采样中" : "立即采样"}
                      </Button>
                      <Button
                        variant="outline"
                        className="control"
                        disabled={
                          !!busy ||
                          (!w.nextRun &&
                            (!ready || data.limit < w.channels.length))
                        }
                        onClick={async () => {
                          if (w.nextRun || (await confirmRun(true)))
                            void run("schedule", {
                              watchId: w.id,
                              on: !w.nextRun,
                              confirm: true,
                            });
                        }}
                      >
                        <Clock size={14} />
                        {w.nextRun ? "暂停计划" : "每日采样"}
                      </Button>
                      <button
                        className="link"
                        onClick={() => onTask(task(w, source))}
                      >
                        <SquarePen size={15} />
                        创建优化任务
                      </button>
                    </div>
                    {w.nextRun && (
                      <p className="watch-muted">
                        下次计划　{stamp(w.nextRun)}
                      </p>
                    )}
                    {!ready && (
                      <p className="watch-muted">
                        自动采样需要连接店铺并配置所选平台。可先录入已有回答。
                      </p>
                    )}
                    {manual === w.id && (
                      <RecordForm watch={w} run={run} busy={!!busy} />
                    )}
                    <History
                      watch={w}
                      source={source}
                      run={run}
                      busy={!!busy}
                    />
                  </article>
                );
              })
            )}
          </section>
        </>
      )}
    </div>
  );
}
