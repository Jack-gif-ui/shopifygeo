"use client";
import { useState, useEffect, type ReactNode } from "react";
import { Download, Plus, SquarePen, ExternalLink } from "lucide-react";
import { download } from "@/lib/csv";
import { example } from "@/lib/impact-demo";
import {
  delta,
  events,
  format,
  metrics,
  range,
  suggestion,
  type Article,
  type Comparison,
  type Metric,
  type Stats,
} from "@/lib/impact";
import { kinds, labels } from "@/lib/traffic";
import { createDraft, type Task } from "./Plan";
type Data = {
  today: string;
  articles: Article[];
  errors: string[];
  catalogAt?: string;
  gid?: string;
  eventId?: string;
  report: Comparison | null;
};
type Props = { id?: string; onTask?: (task: Task) => void };
async function fetchImpact(id: string, b: object): Promise<Data> {
  const res = await fetch("/api/impact", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id, action: "read", ...b }),
  });
  const data = await res.json();
  if (!res.ok) throw Error(data.error || "请重新登录工作台。");
  return data;
}
const group = (r: Comparison) =>
  r.event.publication ? ["发布初期", "下一周期"] : ["改版前", "改版后"];
const trendKeys = [
  ["clicks", "搜索点击"],
  ["aiClicks", "AI 搜索点击"],
  ["sessions", "落地会话"],
  ["aiSessions", "AI 来源会话"],
] as const;
function exportReport(a: Article, r: Comparison, demo: boolean) {
  const [first, last] = group(r);
  download((demo ? "heyice-demo-" : "impact-") + r.event.day, [
    ["文章", a.title],
    ["网址", a.url],
    ["事件", r.event.day, r.event.note],
    ["截至", r.cutoff],
    ["指标", first, last, "变化"],
    ["周期", range(r.before), range(r.after), ""],
    ...metrics.map(([k, label]) => [
      label,
      format(r.before, k),
      format(r.after, k),
      delta(r, k),
    ]),
    ...kinds.map((k) => [
      labels[k] + " 覆盖",
      coverage(r.before, k),
      coverage(r.after, k),
    ]),
    ...[r.before, r.after].flatMap((s, i) => [
      [
        group(r)[i],
        "有链接的回答",
        s.citations.length,
        "有效回答",
        s.valid,
        "未纳入",
        s.excluded,
      ],
      ["日期", "来源", "渠道", "提问", "引用网址"],
      ...s.citations.map((c) => [
        c.day,
        c.source,
        c.channel,
        c.question,
        c.link,
      ]),
      ["日期", ...trendKeys.map((x) => x[1])],
      ...s.points.map((p) => [p.day, ...trendKeys.map(([k]) => p[k] ?? "")]),
    ]),
  ]);
}
function coverage(s: Stats, k: (typeof kinds)[number]) {
  const v = s.coverage[k];
  return v.csv
    ? v.rows
      ? "同周期 CSV"
      : "CSV 未见该页"
    : v.days
      ? "同步 " +
        v.days +
        "/" +
        s.size +
        " 天 · 本页 " +
        v.rows +
        " 天" +
        (v.limited ? " · 受限" : "")
      : "未同步";
}
function Table({
  title,
  columns,
  children,
}: {
  title: string;
  columns: string[];
  children: ReactNode;
}) {
  return (
    <div className="im-table" role="region" aria-label={title} tabIndex={0}>
      <table>
        <thead>
          <tr>
            {columns.map((c) => (
              <th scope="col" key={c}>
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}
function Trend({ r }: { r: Comparison }) {
  const [key, choose] = useState<(typeof trendKeys)[number][0]>("clicks");
  const periods = [r.before, r.after],
    names = group(r);
  const values = periods
    .flatMap((s) => s.points.map((p) => p[key]))
    .filter((v): v is number => v != null);
  const max = Math.max(1, ...values),
    x = (i: number) => 43 + (i * 640) / (r.before.size - 1),
    y = (n: number) => 173 - (145 * n) / max;
  return (
    <section>
      <div className="rs-flex">
        <h2>每日趋势</h2>
        <select
          aria-label="趋势指标"
          value={key}
          onChange={(e) => choose(e.target.value as typeof key)}
        >
          {trendKeys.map(([k, title]) => (
            <option value={k} key={k}>
              {title}
            </option>
          ))}
        </select>
      </div>
      <div className="im-legend">
        {names.map((n, i) => (
          <span key={n}>
            {n} · {range(periods[i])}
          </span>
        ))}
      </div>
      {values.length ? (
        <svg
          className="im-chart"
          viewBox="0 0 720 207"
          role="img"
          aria-label={
            trendKeys.find((t) => t[0] === key)![1] +
            "，按周期第几天对齐，详见下方每日数值表"
          }
        >
          {[0, 0.5, 1].map((f) => (
            <g key={f}>
              <line
                x1="43"
                x2="683"
                y1={y(max * f)}
                y2={y(max * f)}
                stroke="#dce4f3"
              />
              <text textAnchor="end" x="35" y={y(max * f) + 4}>
                {Number((max * f).toPrecision(3))}
              </text>
            </g>
          ))}
          {periods.map(({ points }, j) => (
            <g
              key={j}
              stroke={j ? "#315cea" : "#77879e"}
              fill={j ? "#315cea" : "#77879e"}
            >
              {points.map((p, i) => {
                const val = p[key],
                  prev = points[i - 1]?.[key];
                return val == null ? null : (
                  <g key={p.day}>
                    {prev != null && (
                      <line
                        x1={x(i - 1)}
                        y1={y(prev)}
                        x2={x(i)}
                        y2={y(val)}
                        strokeWidth={j ? 3 : 2}
                        strokeDasharray={j ? "" : "5 4"}
                      />
                    )}
                    <circle cx={x(i)} cy={y(val)} r={3}>
                      <title>{p.day + " · " + val}</title>
                    </circle>
                  </g>
                );
              })}
            </g>
          ))}
          {r.before.points.map((p, i) =>
            i % Math.ceil(r.before.size / 7) === 0 ||
            i === r.before.size - 1 ? (
              <text key={p.day} textAnchor="middle" x={x(i)} y={197}>
                D{i + 1}
              </text>
            ) : null,
          )}
        </svg>
      ) : (
        <p>暂无可绘制的日报。周期 CSV 只计入汇总。</p>
      )}
      <details>
        <summary>每日数值表 · 断点表示缺少该页记录</summary>
        <Table
          title="每日数值"
          columns={["天数", names[0], "前期数值", names[1], "后期数值"]}
        >
          {r.before.points.map((p, i) => (
            <tr key={p.day}>
              <th scope="row">D{i + 1}</th>
              <td>{p.day}</td>
              <td>{p[key] ?? "—"}</td>
              <td>{r.after.points[i].day}</td>
              <td>{r.after.points[i][key] ?? "—"}</td>
            </tr>
          ))}
        </Table>
      </details>
    </section>
  );
}
function Proof({ s, name }: { s: Stats; name: string }) {
  return (
    <section>
      <h2>{name} · 引用证据</h2>
      <div className="im-count">
        {s.valid ? s.citations.length + " / " + s.valid : "—"}{" "}
        <small>链接到本页的回答 / 店铺有效回答</small>
      </div>
      <p>
        自动引用 {s.citations.filter((c) => c.source === "api").length} /{" "}
        {s.api} · 人工引用{" "}
        {s.citations.filter((c) => c.source === "manual").length} / {s.manual} ·
        未纳入 {s.excluded} 次
      </p>
      {s.citations.length ? (
        <div className="im-proof">
          {s.citations.map((c, i) => (
            <div key={i}>
              <small>
                {c.day} · {c.channel} ·{" "}
                {c.source === "manual" ? "人工" : "自动"}
              </small>
              <details>
                <summary>{c.question}</summary>
                {c.excerpt && <p>{c.excerpt}</p>}
                <small>来源链接 · {c.link}</small>
              </details>
            </div>
          ))}
        </div>
      ) : (
        <p>{s.valid ? "有效回答中未见本页链接。" : "暂无有效采样。"}</p>
      )}
      <h3>GA4 可识别 AI 来源</h3>
      {s.sources.length ? (
        s.sources.map((v, i) => (
          <p key={i}>
            {v.name} / {v.medium} · {v.sessions} 会话 · {v.purchases} 次购买
          </p>
        ))
      ) : (
        <p>
          {s.values.sessions != null
            ? "该页记录中未识别到 AI 来源。"
            : "缺少该页的 GA4 记录。"}
        </p>
      )}
    </section>
  );
}
function Report({
  r,
  a,
  demo,
  onTask,
}: {
  r: Comparison;
  a: Article;
  demo: boolean;
  onTask?: Props["onTask"];
}) {
  const names = group(r),
    periods = [r.before, r.after];
  return (
    <>
      <div className="im-periods">
        {periods.map((s, i) => (
          <div key={i}>
            <b>{names[i]}</b> {range(s)} {s.pending && <em>观察中</em>}
          </div>
        ))}
      </div>
      <div className="im-metrics">
        {(["clicks", "aiClicks", "aiSessions", "revenue"] as Metric[]).map(
          (k) => (
            <div key={k}>
              <small>
                {metrics.find((v) => v[0] === k)![1]} · {names[1]}
              </small>
              <strong>{format(r.after, k)}</strong>
              <small>
                前期 {format(r.before, k)}　变化 {delta(r, k)}
              </small>
            </div>
          ),
        )}
      </div>
      <section className="im-tip">
        <div>
          <h2>下一步建议</h2>
          <p>{suggestion(r)}</p>
        </div>
        <div className="rs-flex">
          <button className="rs-btn" onClick={() => exportReport(a, r, demo)}>
            <Download size={16} />
            导出复盘
          </button>
          {onTask && (
            <button
              className="primary"
              onClick={() =>
                onTask({
                  ...createDraft(),
                  title: ("复盘 " + a.title).slice(0, 200),
                  url: a.url,
                  body: [
                    r.event.day + " " + r.event.note,
                    ...periods.map(
                      (s, i) =>
                        names[i] +
                        " " +
                        range(s) +
                        " · 搜索点击 " +
                        format(s, "clicks") +
                        " · 可识别 AI 会话 " +
                        format(s, "aiSessions") +
                        " · 购买收入 " +
                        format(s, "revenue"),
                    ),
                    suggestion(r),
                  ].join("\n"),
                })
              }
            >
              <SquarePen size={16} />
              创建优化任务
            </button>
          )}
        </div>
      </section>
      <Trend r={r} />
      <section>
        <h2>指标明细</h2>
        <p>
          截至 {r.cutoff}，跳过事件当天。金额为落地会话关联的购买收入。AI
          搜索属于整体搜索，AI 来源属于全部来源。
        </p>
        <Table title="两期效果" columns={["指标", ...names, "变化量"]}>
          {metrics.map(([m, title]) => (
            <tr key={m}>
              <th scope="row">{title}</th>
              <td>{format(r.before, m)}</td>
              <td>{format(r.after, m)}</td>
              <td>{delta(r, m)}</td>
            </tr>
          ))}
        </Table>
        <h3>覆盖情况</h3>
        <Table title="数据覆盖" columns={["数据源", ...names]}>
          {kinds.map((k) => (
            <tr key={k}>
              <th scope="row">{labels[k]}</th>
              {periods.map((s) => (
                <td key={s.start}>{coverage(s, k)}</td>
              ))}
            </tr>
          ))}
        </Table>
        <p>
          汇总仅包含已获得的记录。—
          表示缺少记录或无法比较。缺天、受限、来源不同、GA4
          时区不一致时不计算相应变化。币种混用时不汇总金额。发布日期和采样按
          UTC，Google 数据按各自报表日。
        </p>
      </section>
      <div className="im-pair">
        {periods.map((s, i) => (
          <Proof key={s.start} name={names[i]} s={s} />
        ))}
      </div>
      <p>
        引用只按回答中的本页链接计数，同一回答去重。提问和样本量可能变化，无法据此确认某次引用带来了订单。
      </p>
    </>
  );
}

export default function Impact({ id, onTask }: Props) {
  const [data, set] = useState<Data>(),
    [size, period] = useState(14),
    [busy, wait] = useState(false),
    [error, warn] = useState(""),
    [term, search] = useState("");
  useEffect(() => {
    let live = true;
    if (id)
      fetchImpact(id, {})
        .then((d) => {
          if (live) set(d);
        })
        .catch(() => {
          if (live) warn("暂时无法读取文章，请刷新。");
        });
    else set(example());
    return () => {
      live = false;
    };
  }, [id]);
  if (!data) return <p role="status">{error || "正在加载文章…"}</p>;
  const d = data,
    a = d.articles.find((v) => v.gid === d.gid),
    r = d.report;
  const options = d.articles.filter(
    (v) =>
      v.gid === d.gid ||
      (v.title + " " + v.url).toLowerCase().includes(term.trim().toLowerCase()),
  );
  async function load(
    gid: string,
    eventId?: string,
    days = size,
    params: object = {},
  ) {
    if (busy) return false;
    wait(true);
    warn("");
    try {
      set(
        id
          ? await fetchImpact(id, { gid, eventId, size: days, ...params })
          : example(gid, eventId, days),
      );
      period(days);
      return true;
    } catch (e) {
      warn(e instanceof Error ? e.message : "加载失败。");
      return false;
    } finally {
      wait(false);
    }
  }
  return (
    <div className="rs im" aria-busy={busy}>
      {!id && (
        <header className="rs-hero">
          <div>
            <span>HEYICE　 /　 ARTICLE PERFORMANCE</span>
            <h1>文章效果复盘</h1>
            <p>三篇嘻哈首饰文章 · 网址、改版、流量和引用均为模拟数据</p>
          </div>
          <a href="/#impact">正式工作台 ↗</a>
        </header>
      )}
      {id && (
        <div className="rs-flex">
          <h2>
            已发布文章 · {d.articles.length}
            {d.catalogAt && (
              <small>目录更新于 {d.catalogAt.slice(0, 10)}</small>
            )}
          </h2>
          <a className="rs-link" href="#catalog">
            同步目录
          </a>
          <a className="rs-link" href="#traffic">
            流量归因
          </a>
          <a
            className="rs-link"
            href="/heyice/impact"
            target="_blank"
            rel="noreferrer"
          >
            HeyIce 示例 ↗
          </a>
        </div>
      )}
      {d.errors.length > 0 && (
        <p className="rs-msg">
          最近一次同步有失败项（{d.errors.join("、")}
          ），已保留此前记录，请到流量归因查看。
        </p>
      )}
      {!a ? (
        <section>
          <h2>暂无可复盘的已发布文章</h2>
          <p>
            请在 Shopify
            确认文章已发布，再到页面诊断同步目录。未发布的草稿不会进入复盘。
          </p>
        </section>
      ) : (
        <>
          <section>
            <fieldset disabled={busy}>
              <legend>选择文章与观察周期</legend>
              <div className="im-choose">
                {id && (
                  <input
                    aria-label="筛选文章"
                    value={term}
                    placeholder="搜索标题或网址"
                    onChange={(e) => search(e.target.value)}
                  />
                )}
                <select
                  aria-label="选择文章"
                  value={a.gid}
                  onChange={(e) => load(e.target.value)}
                >
                  {options.map((v) => (
                    <option key={v.gid} value={v.gid}>
                      {v.title}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="每期长度"
                  value={size}
                  onChange={(e) =>
                    load(a.gid, d.eventId, Number(e.target.value))
                  }
                >
                  {[7, 14, 28].map((n) => (
                    <option key={n} value={n}>
                      每期 {n} 天
                    </option>
                  ))}
                </select>
              </div>
              {term && (
                <small>筛选后保留当前文章，共 {options.length} 篇</small>
              )}
            </fieldset>
            <div>
              <h2>{a.title}</h2>
              {id ? (
                <a
                  className="rs-link"
                  href={a.url}
                  target="_blank"
                  rel="noreferrer"
                >
                  {a.url} <ExternalLink size={14} />
                </a>
              ) : (
                <small>{a.url}</small>
              )}
              <p>
                {a.fromStudio ? "内容中心交付" : "Shopify 目录"} ·{" "}
                {a.published
                  ? "发布于 " + a.published
                  : "缺少发布日期，请重新同步目录"}
                {id ? " · 网址按 Shopify 路径推算" : ""}
              </p>
            </div>
            <div className="rs-flex">
              {events(a).length > 0 && (
                <select
                  disabled={busy}
                  aria-label="复盘事件"
                  value={d.eventId}
                  onChange={(e) => load(a.gid, e.target.value)}
                >
                  {events(a).map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.day} ·{" "}
                      {e.publication
                        ? "发布后连续两期"
                        : "改版前后 · " + e.note}
                    </option>
                  ))}
                </select>
              )}
              {id && r && !r.event.publication && (
                <button
                  className="rs-link"
                  disabled={busy}
                  onClick={() => {
                    if (confirm("移除此改版记录？原文章和报表数据会保留。"))
                      load(a.gid, d.eventId, size, { action: "remove" });
                  }}
                >
                  移除记录
                </button>
              )}
            </div>
            {id && (
              <details key={a.gid}>
                <summary>记录改版日期</summary>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const form = e.currentTarget;
                    if (
                      await load(a.gid, undefined, size, {
                        ...Object.fromEntries(new FormData(form)),
                        action: "mark",
                      })
                    ) {
                      form.reset();
                      form.closest("details")?.removeAttribute("open");
                    }
                  }}
                >
                  <fieldset disabled={busy}>
                    <legend>按实际修改日期登记，仅用于复盘</legend>
                    <div className="rs-flex">
                      <label>
                        改版日{" "}
                        <input
                          required
                          name="day"
                          type="date"
                          min={a.published || "2000-01-01"}
                          max={d.today}
                        />
                      </label>
                      <input
                        required
                        name="note"
                        maxLength={160}
                        aria-label="改版说明"
                        placeholder="例如增加尺寸表和商品链接"
                      />
                      <button className="primary">
                        <Plus size={16} />
                        保存记录
                      </button>
                    </div>
                  </fieldset>
                </form>
              </details>
            )}
            {error && (
              <div className="rs-msg" role="alert">
                {error}
              </div>
            )}
          </section>
          {r ? (
            <Report r={r} a={a} demo={!id} onTask={onTask} />
          ) : (
            <p>请重新同步发布日期或记录改版日期。</p>
          )}
        </>
      )}
    </div>
  );
}
