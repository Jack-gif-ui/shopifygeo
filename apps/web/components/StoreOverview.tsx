"use client";
import { useState, useEffect } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  ChevronRight,
  Radio,
  RefreshCw,
} from "lucide-react";
import {
  metricNames,
  summarizeStore,
  type Metric,
  type Overview as Report,
} from "@/lib/overview";
import { range } from "@/lib/commerce";
import { priorities } from "@/lib/suggestions";

const metrics = Object.keys(metricNames) as Metric[];
const fmt = (n: number) =>
  n.toLocaleString("zh-CN", { maximumFractionDigits: 2 });
function value(m: Metric, n: number | null, d: Report) {
  if (n === null) return "—";
  if (m === "rate") return fmt(100 * n) + "%";
  return (m === "revenue" ? d.currency + " " : "") + fmt(n);
}
function Change({ metric: m, data: d }: { metric: Metric; data: Report }) {
  const a = d.current[m],
    b = d.previous[m];
  if (a === null) return <span>暂无可用数据</span>;
  if (b === null) return <span>暂无可比上期</span>;
  if (b === 0 && m !== "rate") return <span>上期为 0</span>;
  const v = (100 * (a - b)) / (m === "rate" ? 1 : Math.abs(b));
  const delta = Math.round(v * 100) / 100;
  return (
    <span className={delta > 0 ? "ov-up" : delta < 0 ? "ov-down" : ""}>
      较上期{" "}
      {delta === 0
        ? "持平"
        : (delta > 0 ? "+" : "") +
          fmt(delta) +
          (m === "rate" ? " 个百分点" : "%")}
    </span>
  );
}
function Trend({ data: d, metric: m }: { data: Report; metric: Metric }) {
  const rows = d.daily;
  const vals = rows
    .flatMap((r) => [r.current[m], r.previous[m]])
    .filter((v): v is number => v !== null);
  const high = Math.max(0, ...vals),
    low = Math.min(0, ...vals),
    span = high - low || 1;
  const compare = d.previous[m] !== null;
  const [index, inspect] = useState<number | null>(null);
  const r = rows[index ?? rows.length - 1] ?? rows[rows.length - 1];
  const short = (s: string) => s.slice(5).replace("-", "/");
  const count = rows.filter((r) => r.current[m] !== null).length;
  return (
    <section className="ov-panel ov-trend" aria-label="每日趋势">
      <div className="ov-row">
        <h2>{metricNames[m]}趋势</h2>
        <span>
          有记录 {count} / {rows.length} 天
        </span>
      </div>
      {vals.length ? (
        <>
          <div className="ov-legend">
            <span>
              <i />
              本期 {short(r.day)}　<b>{value(m, r.current[m], d)}</b>
            </span>
            {compare && (
              <span>
                <i />
                上期 {short(r.before)}　<b>{value(m, r.previous[m], d)}</b>
              </span>
            )}
          </div>
          <div className="trend-plot" onMouseLeave={() => inspect(null)}>
            <svg
              aria-hidden="true"
              viewBox="0 0 1000 160"
              preserveAspectRatio="none"
            >
              {(["previous", "current"] as const).map((series) => {
                if (series === "previous" && !compare) return null;
                const points = rows.map((row, i) => {
                  const v = row[series][m];
                  if (v === null) return null;
                  return {
                    x: ((i + 0.5) * 1000) / rows.length,
                    y: 154 - (148 * (v - low)) / span,
                  };
                });
                // Begin a new segment after missing days. Keep isolated samples visible.
                return (
                  <g key={series} className={series}>
                    <path
                      d={points
                        .map((p, i) =>
                          p
                            ? (points[i - 1] ? "L" : "M") + p.x + " " + p.y
                            : "",
                        )
                        .join(" ")}
                      vectorEffect="non-scaling-stroke"
                    />
                    {points.map(
                      (p, i) =>
                        p &&
                        (index === i || (!points[i - 1] && !points[i + 1])) && (
                          <circle key={i} cx={p.x} cy={p.y} r="3" />
                        ),
                    )}
                  </g>
                );
              })}
            </svg>
            {rows.map((point, i) => (
              <button
                key={point.day}
                type="button"
                aria-label={point.day + " " + value(m, point.current[m], d)}
                tabIndex={i === (index ?? rows.length - 1) ? 0 : -1}
                onKeyDown={(e) => {
                  if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
                  e.preventDefault();
                  const target =
                    e.key === "ArrowLeft"
                      ? e.currentTarget.previousElementSibling
                      : e.currentTarget.nextElementSibling;
                  if (target instanceof HTMLButtonElement) target.focus();
                }}
                onClick={() => inspect(i)}
                onMouseEnter={() => inspect(i)}
                onFocus={() => inspect(i)}
                onBlur={() => inspect(null)}
                className={index === i ? "ov-active" : undefined}
              />
            ))}
          </div>
          <div className="ov-axis">
            {[0, Math.floor(rows.length / 2), rows.length - 1].map((i) => (
              <span key={i}>{short(rows[i].day)}</span>
            ))}
          </div>
          <details>
            <summary>查看每日数值</summary>
            <table>
              <caption>{metricNames[m]} · 空缺表示无可用数据</caption>
              <thead>
                <tr>
                  <th>本期</th>
                  <th>数值</th>
                  <th>上期</th>
                  <th>数值</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((p) => (
                  <tr key={p.day}>
                    <td>{short(p.day)}</td>
                    <td>{value(m, p.current[m], d)}</td>
                    <td>{short(p.before)}</td>
                    <td>{value(m, p.previous[m], d)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </details>
        </>
      ) : (
        <p className="ov-empty">
          本期暂无{metricNames[m]}数据。请先检查资源绑定与同步范围。
        </p>
      )}
    </section>
  );
}
async function read(
  id: string | undefined,
  days: number,
  signal: AbortSignal,
): Promise<Report | null> {
  if (!id) {
    const { demoInputs } = await import("@/lib/suggestions-demo");
    return summarizeStore(await demoInputs(days));
  }
  const res = await fetch("/api/overview", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id, days }),
    signal,
  });
  const body = await res.json();
  if (!res.ok) throw Error(body.error || "暂时无法读取本店数据。");
  return body.data;
}
export default function Overview({ id }: { id?: string }) {
  const [days, period] = useState(14),
    [attempt, reload] = useState(0);
  const [data, set] = useState<Report | null>(),
    [error, fail] = useState("");
  const [metric, choose] = useState<Metric | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    set(undefined);
    fail("");
    read(id, days, controller.signal)
      .then((r) => {
        if (!controller.signal.aborted) set(r);
      })
      .catch((e) => {
        if (!controller.signal.aborted)
          fail(
            e instanceof Error &&
              !(e instanceof TypeError || e instanceof SyntaxError)
              ? e.message
              : "读取失败，请检查网络后重试。",
          );
      });
    return () => controller.abort();
  }, [days, id, attempt]);
  const d = data;
  const dest = (key: string) => (id ? "#" + key : "/heyice/" + key);
  const suggestions = (url = "") =>
    (id ? "" : "/heyice/suggestions") +
    "#suggestions?" +
    new URLSearchParams({ days: String(days), url });
  const m =
    metric ??
    (d?.current.clicks == null && d?.current.sessions != null
      ? "sessions"
      : "clicks");
  const sample = (s: Report["samples"]["current"]) =>
    s.valid ? s.hits + " / " + s.valid : "—";
  const dates = d && range(d.dates);
  return (
    <div className="ov">
      <div className="ov-toolbar">
        <div>
          <CalendarDays size={16} />
          {dates ? (
            <span>
              {dates.start} 至 {dates.end}{" "}
              <small>
                对比 {dates.from} 至 {dates.until}
              </small>
            </span>
          ) : (
            "经营数据"
          )}
        </div>
        <div>
          <div role="group" aria-label="分析周期">
            {[7, 14, 28].map((n) => (
              <button
                key={n}
                aria-pressed={days === n}
                onClick={() => period(n)}
              >
                {n} 天
              </button>
            ))}
          </div>
          <button
            className="ov-refresh"
            onClick={() => reload(attempt + 1)}
            aria-label="刷新总览"
            title="重新读取已保存的数据"
          >
            <RefreshCw size={16} />
          </button>
        </div>
      </div>
      {error ? (
        <p className="ov-panel" role="alert">
          {error} <button onClick={() => reload(attempt + 1)}>重试</button>
        </p>
      ) : d === undefined ? (
        <p role="status" className="ov-panel">
          正在读取已保存的店铺数据…
        </p>
      ) : d === null ? (
        <section className="ov-panel">
          <h2>请先连接 Shopify 店铺</h2>
          <p>授权后即可在这里查看本店的搜索、转化和 AI 引用表现。</p>
          <div className="ov-row">
            <a href="#sources">
              管理连接 <ArrowRight size={15} />
            </a>
            <a href="/heyice/overview">查看 HeyIce 模拟案例 ↗</a>
          </div>
        </section>
      ) : (
        <>
          {id && (!d.searchBound || !d.analyticsBound) && (
            <div className="ov-row ov-setup">
              <span>
                {[
                  !d.searchBound && "GSC 站点",
                  !d.analyticsBound && "GA4 媒体资源",
                ]
                  .filter(Boolean)
                  .join("、")}
                尚未绑定，相关指标暂缺。
              </span>
              <a href="#sources">
                设置数据源 <ArrowRight size={15} />
              </a>
            </div>
          )}
          <div className="ov-cards" role="group" aria-label="选择趋势指标">
            {metrics.map((k) => {
              const partial = k === "clicks" ? d.partialSearch : d.partialGA;
              return (
                <button
                  key={k}
                  aria-pressed={m === k}
                  onClick={() => choose(k)}
                  className="ov-kpi"
                >
                  <span>{metricNames[k]}</span>
                  <strong>{value(k, d.current[k], d)}</strong>
                  <Change metric={k} data={d} />
                  <small className={partial ? "ov-partial" : undefined}>
                    {k === "clicks" ? "GSC" : "GA4"}
                    {partial ? " · 数据不全" : ""}
                  </small>
                </button>
              );
            })}
          </div>
          <div className="ov-columns">
            <Trend key={m} data={d} metric={m} />
            <section className="ov-panel ov-ai">
              <h2>
                <Radio size={18} /> AI 搜索与引用
              </h2>
              <div className="ov-value">
                <span>Google AI 搜索点击</span>
                <b>{d.aiSearch === null ? "—" : fmt(d.aiSearch)}</b>
              </div>
              <p>
                GSC 单列 · {d.aiDays}/{d.dates.days} 天
                {d.aiLimited ? " · 受限" : ""}，不与总点击相加
              </p>
              <div className="ov-value">
                <span>AI 来源会话</span>
                <b>{d.aiSessions === null ? "—" : fmt(d.aiSessions)}</b>
              </div>
              <p>按 GA4 会话来源识别{d.partialGA ? " · 数据不全" : ""}</p>
              <div className="ov-value">
                <span>页面引用命中 / 有效采样</span>
                <b>{sample(d.samples.current)}</b>
              </div>
              <p>
                上期 {sample(d.samples.previous)} · 本期排除{" "}
                {d.samples.current.excluded} 次无效采样
              </p>
              <p>
                {d.samples.start} 至 {d.today} · 按采样次数统计
              </p>
              {id && (
                <a href="#monitor">
                  查看采样记录 <ArrowUpRight size={15} />
                </a>
              )}
            </section>
          </div>
          <section className="ov-panel">
            <div className="ov-row">
              <h2>优先处理的页面</h2>
              <a href={suggestions()}>
                全部建议（{d.total}）<ArrowRight size={15} />
              </a>
            </div>
            {d.pages.length ? (
              d.pages.map((p) => (
                <a className="ov-item" href={suggestions(p.url)} key={p.url}>
                  <span className={"ov-level ov-p" + p.priority}>
                    P{p.priority} · {priorities[p.priority - 1]}
                  </span>
                  <span>
                    <b>{p.title}</b>
                    <small>{new URL(p.url).pathname}</small>
                  </span>
                  <span>
                    <b>{p.reason.name}</b>
                    <small>{p.reason.proof}</small>
                  </span>
                  <span>
                    {p.state || "查看建议"} <ChevronRight size={16} />
                  </span>
                </a>
              ))
            ) : (
              <p className="ov-empty">
                现有记录尚未触发建议。可先检查下方的数据覆盖范围。
              </p>
            )}
          </section>
          <section className="ov-panel ov-sources">
            <div className="ov-row">
              <h2>数据覆盖</h2>
              {id && (
                <a href="#sources">
                  管理连接与同步 <ArrowRight size={15} />
                </a>
              )}
            </div>
            <div className="ov-split">
              {[
                [
                  "gsc",
                  "Google 搜索",
                  d.coverage.gsc,
                  d.impressions === null
                    ? "曝光 —"
                    : fmt(d.impressions) + " 次曝光",
                ],
                [
                  "commerce",
                  "电商转化",
                  d.coverage.commerce,
                  d.purchases === null
                    ? "购买 —"
                    : fmt(d.purchases) + " 次购买",
                ],
                ["audit", "技术审计", d.coverage.audit, "查看审计记录"],
              ].map(([k, title, coverage, n]) => (
                <a key={k} href={dest(k)}>
                  <b>
                    {title}
                    <ArrowUpRight size={15} />
                  </b>
                  <span>{coverage}</span>
                  <small>{n}</small>
                </a>
              ))}
            </div>
            <p>
              搜索与转化截至 3 天前。GA4 按媒体资源时区
              {d.zone ? "（" + d.zone + "）" : ""}
              统计。仅在两期数据完整、口径可比时显示变化。空缺用 — 表示。
            </p>
            {d.notes.map((note) => (
              <p key={note}>{note}</p>
            ))}
            {id && <a href="/heyice/overview">查看 HeyIce 模拟案例 ↗</a>}
          </section>
        </>
      )}
    </div>
  );
}
