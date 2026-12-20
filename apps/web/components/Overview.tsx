import { useState } from "react";
import {
  ChevronDown,
  ArrowUpRight,
  ArrowDownRight,
  MousePointerClick,
  Eye,
  Quote,
  Wallet,
  ArrowRight,
  Info,
} from "lucide-react";
import {
  colors,
  platforms,
  fmt,
  money,
  ratio,
  change,
  type Report,
} from "@/lib/metrics";
import { Trend, Spark, type Mode } from "./Charts";
export function Provider({ index }: { index: number }) {
  return (
    <span className="provider">
      {index === 3 ? (
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden>
          <path
            fill="#4778ed"
            d="M10 1Q11 10 20 11Q11 12 10 22Q9 12 0 11Q9 10 10 1"
          />
          <path
            fill="#9a71ef"
            d="M19 0Q19 5 24 5Q19 5 19 10Q19 5 14 5Q19 5 19 0"
          />
        </svg>
      ) : (
        <img
          width="17"
          height="17"
          alt=""
          src={["/openai.svg", "/google-color.svg", "/gemini-color.svg"][index]}
        />
      )}{" "}
      {platforms[index]}
    </span>
  );
}
const metrics = [
  {
    key: "clicks",
    title: "Google 搜索点击",
    Icon: MousePointerClick,
    color: "#4065ef",
    desc: "Google 网页搜索点击总量，包含 AI 搜索点击。",
  },
  {
    key: "aiImpressions",
    title: "AI 搜索曝光",
    Icon: Eye,
    color: "#8661ed",
    desc: "Google AI Overviews 和 AI Mode 的合计曝光。",
  },
  {
    key: "cites",
    title: "AI 引用次数",
    Icon: Quote,
    color: "#0aa895",
    desc: "四个渠道的模拟回答中引用店铺 URL 的次数。",
  },
  {
    key: "revenue",
    title: "关联销售额",
    Icon: Wallet,
    color: "#ef9737",
    desc: "以该页面作为落地页的会话内成交收入（USD），不代表 AI 带来的增量。",
  },
] as const;
export function Metrics({ now, before }: { now: Report; before: Report }) {
  return (
    <div className="metrics">
      {metrics.map(({ key, title, Icon, color, desc }) => {
        const delta = change(now.total[key], before.total[key]) ?? 0;
        const chunk = Math.ceil(now.period.length / 15);
        const samples = Array.from(
          { length: Math.ceil(now.period.length / chunk) },
          (_, i) => {
            const items = now.period.slice(i * chunk, (i + 1) * chunk);
            return items.reduce((n, d) => n + d[key], 0) / items.length;
          },
        );
        return (
          <section key={key} className="card metric">
            <h2>
              <span
                className="tint"
                style={{ background: color + "15", color }}
              >
                <Icon size={17} />
              </span>
              {title}
              <span
                className="hint"
                aria-label={desc}
                tabIndex={0}
                role="note"
                data-tip={desc}
              >
                <Info size={14} />
              </span>
            </h2>
            <strong>
              {key === "revenue" ? money(now.total[key]) : fmt(now.total[key])}
            </strong>
            <div className="comparison">
              <span className={delta < 0 ? "negative" : ""}>
                {delta < 0 ? (
                  <ArrowDownRight size={14} />
                ) : (
                  <ArrowUpRight size={14} />
                )}
                {Math.abs(delta).toFixed(1)}%
              </span>{" "}
              较上期
            </div>
            <Spark values={samples} color={color} />
          </section>
        );
      })}
    </div>
  );
}
export function Analytics({
  now,
  onProvider,
  seo = false,
}: {
  now: Report;
  onProvider: (id: number) => void;
  seo?: boolean;
}) {
  const [mode, setMode] = useState<Mode>("clicks"),
    [hidden, hide] = useState(-1);
  let cursor = 0;
  const stops = now.sources
    .map((n, i) => {
      const start = cursor;
      cursor += (n / now.total.cites) * 100;
      return (
        colors[i] +
        " " +
        start +
        "% " +
        (cursor - 0.5) +
        "%, white " +
        (cursor - 0.5) +
        "% " +
        cursor +
        "%"
      );
    })
    .join(", ");
  return (
    <div className="plots">
      <section className="card lineplot">
        <header>
          <h2>搜索趋势</h2>
          <div className="group-btn">
            {(["clicks", "impressions"] as const).map((m) => (
              <button
                key={m}
                aria-pressed={mode === m}
                onClick={() => setMode(m)}
              >
                {m === "clicks" ? "点击量" : "曝光量"}
              </button>
            ))}
          </div>
        </header>
        <div className="legend">
          {["Google 搜索总量", "其中 AI 搜索"].map((name, i) => (
            <button
              key={i}
              onClick={() => hide(hidden === i ? -1 : i)}
              aria-pressed={hidden !== i}
            >
              <i style={{ background: colors[i] }} />
              {name}
            </button>
          ))}
        </div>
        <Trend days={now.period} mode={mode} hidden={hidden} />
      </section>
      {seo ? (
        <section className="card inner seo">
          <h2>Google 搜索明细</h2>
          <p>AI 搜索包含在搜索总量中</p>
          <table>
            <caption className="sr-only">Google 搜索明细</caption>
            <thead>
              <tr>
                <th scope="col">指标</th>
                <th scope="col">搜索总量</th>
                <th scope="col">其中 AI</th>
              </tr>
            </thead>
            <tbody>
              {[
                [
                  "曝光量",
                  fmt(now.total.impressions),
                  fmt(now.total.aiImpressions),
                ],
                ["点击量", fmt(now.total.clicks), fmt(now.total.aiClicks)],
                [
                  "点击率",
                  ratio(now.total.clicks, now.total.impressions),
                  ratio(now.total.aiClicks, now.total.aiImpressions),
                ],
              ].map(([title, all, ai]) => (
                <tr key={title}>
                  <th scope="row">{title}</th>
                  <td>{all}</td>
                  <td>{ai}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="summary-line">
            AI 点击占比<b>{ratio(now.total.aiClicks, now.total.clicks)}</b>
          </div>
        </section>
      ) : (
        <section className="card breakdown">
          <header>
            <h2>AI 引用分布</h2>
            <button className="link" onClick={() => onProvider(-1)}>
              查看详情 <ArrowRight size={14} />
            </button>
          </header>
          <div
            className="donut"
            style={{ background: "conic-gradient(" + stops + ")" }}
          >
            <div>
              <strong>{fmt(now.total.cites)}</strong>总引用次数
            </div>
          </div>
          <div className="distribution">
            {now.sources.map((n, i) => (
              <button key={i} onClick={() => onProvider(i)}>
                <i style={{ background: colors[i] }} />
                <Provider index={i} />
                <b>{((n / now.total.cites) * 100).toFixed(1)}%</b>
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
export function Period({
  days,
  setDays,
}: {
  days: number;
  setDays: (d: number) => void;
}) {
  return (
    <label className="control select">
      <svg
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
        aria-hidden="true"
      >
        <rect x="3" y="5" width="18" height="16" rx="3" />
        <path d="M7 2v6M17 2v6M3 11h18" />
      </svg>
      最近 {days} 天<ChevronDown size={14} />
      <select
        aria-label="时间范围"
        value={days}
        onChange={(e) => setDays(+e.target.value)}
      >
        {[7, 28, 90].map((n) => (
          <option key={n} value={n}>
            最近 {n} 天
          </option>
        ))}
      </select>
    </label>
  );
}
