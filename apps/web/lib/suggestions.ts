import { issues, type Run } from "./audit";
import {
  analyse,
  initial,
  range,
  type Board as Commerce,
  type Dates,
} from "./commerce";
import { type Board as Search } from "./gsc";
import { canonical, safeLink } from "./monitor";
import { shift } from "./traffic";

export const sources = {
  audit: "技术审计",
  commerce: "GA4",
  gsc: "GSC",
  monitor: "AI 引用",
};
export type Source = keyof typeof sources;
export const priorities = ["优先处理", "重点排查", "优化机会"] as const;
type Level = 1 | 2 | 3;
type Finding = {
  source: Source;
  level: Level;
  name: string;
  proof: string;
  action: string;
};
export type Suggestion = {
  url: string;
  title: string;
  priority: Level;
  reasons: Finding[];
  context: string[];
  why: string;
};
export type Sample = {
  watchId: string;
  target: string;
  question: string;
  market: string;
  channel: string;
  source: string;
  result: string;
  at: string;
};
export type Inputs = {
  origin: string;
  today: string;
  dates: Dates;
  search?: Search;
  fallback?: boolean;
  commerce?: Commerce;
  runs: Run[];
  samples: Sample[];
  catalog?: { url: string; title: string }[];
};
const fmt = (x: number) =>
  x.toLocaleString("zh-CN", { maximumFractionDigits: 2 });
export const heading = (s: Suggestion) =>
  ("P" + s.priority + " · " + s.reasons[0].name + " · " + s.title).slice(
    0,
    200,
  );
export function brief(s: Suggestion, dates: Dates) {
  const d = range(dates);
  return [
    "优先级依据 · " + s.why,
    "搜索与转化周期 " + d.start + " 至 " + d.end,
    ...s.context,
    "",
    ...s.reasons.flatMap((r, i) => [
      i + 1 + ". " + sources[r.source] + " · " + r.name,
      r.proof,
      r.action,
      "",
    ]),
    "完成后在对应来源复查，并记录改动日期和结果。",
  ].join("\n");
}
export function buildSuggestions({
  origin,
  today,
  dates,
  search,
  commerce,
  runs,
  samples,
  catalog = [],
  fallback = false,
}: Inputs) {
  const pages = new Map<
    string,
    {
      url: string;
      title: string;
      reasons: Finding[];
      context: string[];
      sessions: number;
      impressions: number;
    }
  >();
  const normalize = (value: string) =>
    safeLink(value) && new URL(value).origin === origin ? canonical(value) : "";
  const titles = new Map(catalog.map((p) => [normalize(p.url), p.title]));
  function page(value: string, name = "") {
    const url = normalize(value);
    if (!url || url.length > 2048) return;
    let item = pages.get(url);
    if (!item) {
      item = {
        url,
        title: titles.get(url) || name || new URL(url).pathname,
        context: [],
        reasons: [],
        sessions: 0,
        impressions: 0,
      };
      pages.set(url, item);
    } else if (name && item.title === new URL(url).pathname) item.title = name;
    return item;
  }
  const checked = new Set<string>();
  for (const run of [...runs].sort((a, b) => b.at.localeCompare(a.at))) {
    const at = run.at.slice(0, 10);
    if (at < shift(today, -29) || at > today) continue;
    for (const p of run.pages) {
      const row = page(p.url, p.title);
      if (!row || checked.has(row.url)) continue;
      checked.add(row.url);
      for (const issue of issues(p, run.pages).slice(0, 4)) {
        row.reasons.push({
          source: "audit",
          level: issue.level,
          name: issue.name,
          proof: at + " · " + issue.proof.slice(0, 350),
          action: issue.action,
        });
      }
    }
  }
  if (commerce) {
    const full =
      commerce.coverage.current === dates.days && !commerce.coverage.limited;
    for (const c of analyse(commerce, initial).rows) {
      const item = page(c.url, c.title),
        now = c.now;
      if (!item || !now) continue;
      item.sessions = now.sessions;
      const money = (v: number) => commerce.currency + " " + fmt(v);
      const proof =
        fmt(now.sessions) +
        " 次会话，" +
        (now.checkouts == null ? "" : fmt(now.checkouts) + " 次开始结账，") +
        fmt(now.purchases) +
        " 次购买";
      item.context.push(
        "GA4 · " +
          proof +
          (now.revenue != null ? "，收入 " + money(now.revenue) : "") +
          (full ? "" : "（部分数据）"),
      );
      if (!full) continue;
      if (c.flags.includes("checkout") || c.flags.includes("traffic")) {
        const checkout = c.flags.includes("checkout");
        item.reasons.push({
          source: "commerce",
          level: 2,
          name: checkout ? "有结账未购买" : "有流量未购买",
          proof,
          action: checkout
            ? "先验证购买事件，再用测试订单检查移动端运费、支付选项和结账流程。"
            : "检查购买事件和落地页的商品入口，让读者能从选购建议直接进入对应商品。",
        });
      }
      if (
        c.flags.includes("decline") &&
        c.prior?.revenue != null &&
        now.revenue != null
      )
        item.reasons.push({
          source: "commerce",
          level: 2,
          name: "落地页收入下降",
          proof:
            "上期 " + money(c.prior.revenue) + "，本期 " + money(now.revenue),
          action:
            "对照两期各渠道的会话和购买会话率，排查流量变化、库存及退款。",
        });
    }
  }
  if (search) {
    const { pages: p, terms } = search;
    for (const r of p.detail) {
      const item = page(r.url, r.title);
      if (!item) continue;
      item.impressions = r.impressions;
      const proof =
        fmt(r.impressions) +
        " 次曝光，" +
        fmt(r.clicks) +
        " 次点击，CTR " +
        (r.ctr * 100).toFixed(2) +
        "%";
      item.context.push(
        "GSC · " +
          proof +
          (p.current === dates.days && !p.limited ? "" : "（部分数据）"),
      );
      if (p.current !== dates.days || p.limited) continue;
      if (r.flags.includes("decay") && r.prior)
        item.reasons.push({
          source: "gsc",
          level: 2,
          name: "搜索点击下降",
          proof:
            "上期 " +
            fmt(r.prior.clicks) +
            " 次，本期 " +
            fmt(r.clicks) +
            " 次",
          action: "对比两期主词排名与曝光，检查页面改版、搜索需求及信息时效。",
        });
      if (r.flags.includes("low"))
        item.reasons.push({
          source: "gsc",
          level: 2,
          name: "高曝光低点击率",
          proof,
          action:
            "核对排名靠前的查询，改写与搜索意图一致的标题和摘要，再观察点击率。",
        });
    }
    // One top example per issue and URL prevents long keyword lists from dominating priority.
    const seen = new Set<string>();
    if (terms.current === dates.days && !terms.limited)
      for (const r of terms.detail) {
        const item = page(r.url, r.title);
        if (!item || !r.query) continue;
        for (const tag of ["overlap", "near"] as const) {
          const key = tag + item.url;
          if (!r.flags.includes(tag) || seen.has(key)) continue;
          seen.add(key);
          const overlap = tag === "overlap";
          item.reasons.push({
            source: "gsc",
            level: overlap ? 2 : 3,
            name: overlap ? "同词多页曝光" : "关键词排名 4–20",
            proof:
              "“" +
              r.query.slice(0, 180) +
              "” · " +
              (overlap ? r.competition : "平均排名 " + r.position?.toFixed(1)) +
              " · " +
              fmt(r.impressions) +
              " 次曝光",
            action: overlap
              ? "对比同词落地页的选购与交易意图，确认重叠后再调整内链。"
              : "围绕该词补齐比较依据、尺寸或使用说明，并从相关页面增加入口。",
          });
        }
      }
  }
  const byWatch = new Map<string, Sample[]>();
  let valid = 0;
  for (const s of samples) {
    if (
      s.at.slice(0, 10) < shift(today, 1 - dates.days) ||
      s.at.slice(0, 10) > today ||
      !["hit", "miss"].includes(s.result) ||
      !normalize(s.target)
    )
      continue;
    const key = JSON.stringify([
      s.watchId,
      s.target,
      s.channel,
      s.source,
      s.market,
    ]);
    const series = byWatch.get(key) ?? [];
    series.push(s);
    byWatch.set(key, series);
    valid++;
  }
  for (const series of byWatch.values()) {
    series.sort((a, b) => b.at.localeCompare(a.at));
    const [s, previous] = series;
    if (s.result !== "miss" || !previous || previous.at === s.at) continue;
    const lost = previous.result === "hit";
    if (
      !lost &&
      !(
        series.length >= 3 &&
        series.slice(0, 3).every((p) => p.result === "miss") &&
        new Set(series.slice(0, 3).map((p) => p.at.slice(0, 10))).size === 3
      )
    )
      continue;
    const item = page(s.target);
    if (!item) continue;
    const name = lost ? "最近一次未再引用" : "连续三次未引用";
    if (item.reasons.some((r) => r.name === name)) continue;
    item.reasons.push({
      source: "monitor",
      level: lost ? 2 : 3,
      name,
      proof: [
        s.channel,
        s.market.toUpperCase(),
        s.source === "manual" ? "人工" : "自动",
        s.question.slice(0, 220),
        ...series
          .slice(0, lost ? 2 : 3)
          .reverse()
          .map(
            (v) =>
              v.at.slice(0, 10) + (v.result === "hit" ? " 引用" : " 未引用"),
          ),
      ].join(" · "),
      action:
        "复查同一问题下的来源列表，对比被引用页面，补充可核实的事实并再次采样。",
    });
  }
  const list: Suggestion[] = [...pages.values()]
    .filter((p) => p.reasons.length)
    .map((p) => {
      p.reasons.sort(
        (a, b) => a.level - b.level || a.name.localeCompare(b.name),
      );
      const level = p.reasons[0].level;
      const multi =
        new Set(p.reasons.filter((r) => r.level <= 2).map((r) => r.source))
          .size >= 2;
      const priority: Level = multi ? 1 : level;
      const why =
        level === 1
          ? "技术审计发现高优先级问题"
          : multi
            ? "至少两个来源提示需要重点排查"
            : level === 2
              ? "存在需要核实的表现变化或页面问题"
              : "可安排在高优先级事项之后";
      return { ...p, priority, why };
    })
    .sort(
      (a, b) =>
        a.priority - b.priority ||
        a.reasons[0].level - b.reasons[0].level ||
        b.sessions - a.sessions ||
        b.impressions - a.impressions ||
        a.url.localeCompare(b.url),
    );
  const coverage = {
    gsc: !search
      ? "未绑定站点"
      : (fallback ? "日报 · " : "深度分析 · ") +
        search.pages.current +
        "/" +
        dates.days +
        " 天" +
        (search.pages.limited ? " · 受限" : ""),
    commerce: !commerce
      ? "未绑定资源"
      : commerce.coverage.current +
        "/" +
        dates.days +
        " 天" +
        (commerce.coverage.limited ? " · 受限" : ""),
    monitor: valid + " 次有效页面采样",
    audit: checked.size + " 页 · 近 30 天",
  };
  const notes: string[] = [];
  if (search && (search.pages.current < dates.days || search.pages.limited))
    notes.push("GSC 页面数据不全，暂不判断页面点击表现。");
  if (search && (search.terms.current < dates.days || search.terms.limited))
    notes.push("GSC 关键词明细不全，暂不判断排名和同词多页。");
  if (
    search &&
    [search.pages, search.terms].some((t) => t.total > t.detail.length)
  )
    notes.push("搜索明细按各组曝光前 5,000 条分析。");
  if (
    commerce &&
    (commerce.coverage.current < dates.days || commerce.coverage.limited)
  )
    notes.push("GA4 数据不全，暂不判断购买及收入表现。");
  return {
    dates,
    today,
    coverage,
    notes,
    total: list.length,
    items: list.slice(0, 300),
  };
}
