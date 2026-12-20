import { analyse, initial, range, summarize } from "./commerce";
import { canonical, safeLink } from "./monitor";
import { best, hostOf, type Term } from "./research";
import { shift } from "./traffic";
import { issues } from "./audit";
import { buildSuggestions, type Inputs, type Sample } from "./suggestions";

export const limits = {
  clickDrop: ["点击下降超过 (%)", 1, 100, 30],
  minClicks: ["上期最低点击", 1, 1000000, 30],
  revenueDrop: ["收入下降超过 (%)", 1, 100, 30],
  minRevenue: ["上期最低收入（原币）", 1, 10000000, 100],
  sessions: ["商品最低会话数", 1, 1000000, 100],
  misses: ["连续未引用次数", 1, 10, 3],
  gap: ["同步中断天数", 1, 30, 2],
} as const;
export const toggles = {
  search: "搜索点击",
  rank: "关键词跌出前十",
  ai: "AI 引用流失",
  sales: "购买收入",
  conversion: "商品零购买",
  audit: "技术异常",
  sync: "同步与授权",
  recovery: "首页显示恢复提醒",
  weekly: "首页提示新周报",
  review: "首页提示到期复查",
};
export type Rules = Record<keyof typeof limits, number> &
  Record<keyof typeof toggles, boolean>;
export const defaults = Object.fromEntries([
  ...Object.entries(limits).map(([k, v]) => [k, v[3]]),
  ...Object.keys(toggles).map((k) => [k, true]),
]) as Rules;
export function validateRules(input: unknown): Rules | null {
  if (!input || typeof input !== "object") return null;
  const raw = input as Rules,
    result = { ...defaults };
  for (const k of Object.keys(limits) as (keyof typeof limits)[]) {
    const [, min, max] = limits[k];
    if (!Number.isInteger(raw[k]) || raw[k] < min || raw[k] > max) return null;
    result[k] = raw[k];
  }
  for (const k of Object.keys(toggles) as (keyof typeof toggles)[]) {
    if (typeof raw[k] !== "boolean") return null;
    result[k] = raw[k];
  }
  return result;
}
export type Signal = {
  key: string;
  rule: keyof typeof toggles;
  title: string;
  url: string;
  proof: string;
  action: string;
};
export type Incident = Signal & {
  since: string;
  seen: string;
  resolved: string;
  pending: boolean;
};
export type Health = {
  errors?: string[];
  ok?: string[];
  expired?: boolean;
  scheduled?: boolean;
  last?: string;
  bound?: boolean;
};
export const numberText = (n: number) =>
  n.toLocaleString("zh-CN", { maximumFractionDigits: 2 });
export function check(
  input: Inputs,
  r: Rules,
  previous: Incident[],
  terms: Term[] = [],
  health: Health = {},
) {
  const { origin, today, commerce, search } = input;
  const prior = new Map(previous.map((a) => [a.key, a]));
  const found = new Map<string, Incident>();
  function record(
    rule: Signal["rule"],
    id: string,
    bad: boolean,
    title: string,
    proof: string,
    action: string,
    url = "",
  ) {
    if (!r[rule]) return;
    const key = JSON.stringify([rule, id]),
      old = prior.get(key);
    prior.delete(key);
    if (!bad) {
      if (old && !old.resolved)
        found.set(key, { ...old, resolved: today, pending: false });
      else if (old) found.set(key, old);
      return;
    }
    found.set(key, {
      rule,
      key,
      title,
      proof,
      action,
      url,
      pending: false,
      since: old && !old.resolved ? old.since : today,
      seen: today,
      resolved: "",
    });
  }
  function decline(
    rule: "sales" | "search",
    a: number | undefined | null,
    b: number | undefined | null,
    min: number,
    threshold: number,
    unit = "",
  ) {
    if (a == null || b == null || a < min) return;
    const pct = ((a - b) * 100) / a;
    record(
      rule,
      "store",
      pct > threshold,
      rule === "sales" ? "全店购买收入下降" : "全店搜索点击下降",
      "上期 " +
        unit +
        numberText(a) +
        " → 本期 " +
        unit +
        numberText(b) +
        "，下降 " +
        numberText(pct) +
        "%",
      rule === "sales"
        ? "核对购买事件与商品落地页，按来源检查收入变化。"
        : "查看点击衰退页面、主词排名和搜索摘要。",
    );
  }
  decline(
    "search",
    search?.pages.previousSummary?.clicks,
    search?.pages.summary?.clicks,
    r.minClicks,
    r.clickDrop,
  );
  if (commerce) {
    const { now, prior } = summarize(commerce.rows);
    if (commerce.comparableMoney)
      decline(
        "sales",
        prior?.revenue,
        now?.revenue,
        r.minRevenue,
        r.revenueDrop,
        commerce.currency + " ",
      );
    if (
      commerce.coverage.current === 7 &&
      !commerce.coverage.limited &&
      commerce.zone
    ) {
      for (const page of analyse(commerce, initial).rows) {
        const s = page.now;
        if (
          !s ||
          page.kind !== "商品" ||
          !page.url ||
          (!s.purchases && s.sessions < r.sessions)
        )
          continue;
        record(
          "conversion",
          page.url,
          !s.purchases,
          "高流量商品未产生购买",
          numberText(s.sessions) + " 次会话，购买 0 次",
          "核对购买埋点、库存、运费和结账流程。",
          page.url,
        );
      }
    }
  }
  for (const term of terms) {
    const [last, ...past] = term.history;
    if (!last || last.at.slice(0, 10) < shift(today, -29)) continue;
    const host = hostOf(origin),
      rank = best(last, host);
    const id = term.id + "|" + last.source;
    const before = past.find(
      (s) =>
        s.source === last.source &&
        s.at.slice(0, 10) >= shift(today, -29) &&
        best(s, host),
    );
    if (rank || (before && last.rows.length === 10)) {
      record(
        "rank",
        id,
        !rank,
        term.keyword + " 跌出前十",
        term.market +
          " · " +
          term.device +
          " · " +
          last.source +
          " · " +
          (before?.at.slice(0, 10) || "") +
          " #" +
          best(before, host) +
          " → " +
          last.at.slice(0, 10) +
          " 前十未见",
        "比较同市场、同设备的结果与竞争页面。",
        before?.rows.find((v) => v.rank === best(before, host))?.url ?? "",
      );
    }
  }
  const series = new Map<string, Sample[]>();
  for (const s of input.samples) {
    if (
      !safeLink(s.target) ||
      new URL(s.target).origin !== origin ||
      !["miss", "hit"].includes(s.result) ||
      s.at.slice(0, 10) < shift(today, -29) ||
      s.at.slice(0, 10) > today
    )
      continue;
    const id = JSON.stringify([
      s.watchId,
      s.source,
      s.channel,
      s.market,
      s.target,
    ]);
    const rows = series.get(id) ?? [];
    rows.push(s);
    series.set(id, rows);
  }
  for (const [id, rows] of series) {
    rows.sort((a, b) => b.at.localeCompare(a.at));
    const n = rows.findIndex((s) => s.result === "hit"),
      s = rows[0];
    if (n === 0 || n >= r.misses)
      record(
        "ai",
        id,
        n > 0,
        s.channel + " 引用流失",
        s.question +
          " · " +
          s.market +
          " · 上次命中后连续 " +
          n +
          " 次有效采样未引用",
        "核对同一问题的引用来源与页面内容。",
        s.target,
      );
  }
  const visited = new Set<string>();
  for (const run of [...input.runs].sort((a, b) => b.at.localeCompare(a.at))) {
    if (run.at.slice(0, 10) < shift(today, -29) || run.at.slice(0, 10) > today)
      continue;
    for (const page of run.pages) {
      if (
        !safeLink(page.url) ||
        new URL(page.url).origin !== origin ||
        visited.has(page.url)
      )
        continue;
      visited.add(page.url);
      if (page.failure || !page.status) continue;
      const all = issues(page, run.pages);
      for (const name of [
        "HTTP 错误",
        "页面重定向",
        "Googlebot 抓取受限",
        "Google 索引需核对",
        "检测到 noindex",
      ]) {
        if (
          name === "Google 索引需核对" &&
          !["PASS", "FAIL", "NEUTRAL"].includes(page.inspection?.verdict ?? "")
        )
          continue;
        if (name === "检测到 noindex" && !page.facts) continue;
        if (name === "Googlebot 抓取受限" && page.robotBlocked === null)
          continue;
        const issue = all.find((i) => i.name === name);
        record(
          "audit",
          page.url + "|" + name,
          !!issue,
          name,
          run.at.slice(0, 10) + " · " + issue?.proof,
          issue?.action ?? "",
          page.url,
        );
      }
    }
  }
  record(
    "sync",
    "shop",
    !!health.expired,
    "Shopify 授权需要更新",
    "店铺刷新令牌已过期。",
    "前往店铺管理重新授权。",
  );
  if (health.bound) {
    const errors = health.errors ?? [];
    // A GA4-only retry cannot clear a failed Search Console import.
    for (const [key, label] of Object.entries({
      auth: "Google 授权或连接",
      overall: "GSC 搜索",
      generativeAi: "Google AI 搜索",
      ga4: "GA4",
    })) {
      const failed = errors.includes(key);
      if (
        failed ||
        (key === "auth" ? !!health.ok?.length : health.ok?.includes(key))
      )
        record(
          "sync",
          key,
          failed,
          label + (key === "auth" ? "异常" : "同步失败"),
          label + " 未能完成最近一次同步。",
          "检查资源、授权与同步记录后重试。",
        );
    }
    if (health.scheduled)
      record(
        "sync",
        "gap",
        !!health.scheduled &&
          (!health.last || health.last < shift(input.dates.end, 1 - r.gap)),
        "日报更新中断",
        "最早停更的数据源截至 " +
          (health.last || "暂无记录") +
          "，应覆盖至 " +
          input.dates.end,
        "检查每日同步是否运行，补齐缺失日期。",
      );
  }
  for (const a of prior.values())
    if (r[a.rule]) found.set(a.key, { ...a, pending: !a.resolved });
  return [...found.values()]
    .filter((a) => !a.resolved || a.resolved >= shift(today, -6))
    .sort(
      (a, b) =>
        Number(!!a.resolved) - Number(!!b.resolved) ||
        Number(a.pending) - Number(b.pending) ||
        b.seen.localeCompare(a.seen),
    );
}
export function weekEnd(cutoff: string) {
  return shift(cutoff, -new Date(cutoff).getUTCDay());
}
export function weekly(input: Inputs) {
  const { search, commerce, dates, origin } = input;
  const { start, from, end } = range(dates);
  const p = search?.pages;
  const { now, prior } = summarize(commerce?.rows ?? []);
  const refs = summarize(
    commerce?.rows.filter((t) => t.group.startsWith("AI · ")) ?? [],
  );
  const hits = new Set<string>(),
    past = new Set<string>();
  let valid = 0,
    old = 0;
  for (const s of input.samples) {
    const day = s.at.slice(0, 10);
    if (
      day < from ||
      day > end ||
      !safeLink(s.target) ||
      new URL(s.target).origin !== origin ||
      !["hit", "miss"].includes(s.result)
    )
      continue;
    if (day >= start) valid++;
    else old++;
    if (s.result === "hit")
      (day >= start ? hits : past).add(canonical(s.target));
  }
  const report = buildSuggestions({ ...input, today: end });
  return {
    start,
    end,
    from,
    metrics: [
      {
        name: "搜索点击",
        value: p?.summary?.clicks ?? null,
        before: p?.previousSummary?.clicks ?? null,
      },
      {
        name: "AI 来源会话",
        value: refs.now?.sessions ?? null,
        before: refs.prior?.sessions ?? null,
      },
      {
        name: "购买收入 " + (commerce?.currency ?? ""),
        value: now?.revenue ?? null,
        before: prior?.revenue ?? null,
      },
      {
        name: "引用命中页面",
        value: valid ? hits.size : null,
        before: old ? past.size : null,
      },
    ],
    newPages:
      valid && old ? [...hits].filter((u) => !past.has(u)).length : null,
    valid,
    old,
    coverage: report.coverage,
    urgent: report.items.filter((i) => i.priority === 1).length,
    total: report.total,
    actions: report.items.slice(0, 10).map((i) => ({
      title: i.title + " · " + i.reasons[0].name,
      url: i.url,
      proof: i.reasons[0].proof,
      action: i.reasons[0].action,
    })),
  };
}
export type Week = ReturnType<typeof weekly>;
export type Digest = { at: string; incidents: Incident[]; weeks: Week[] };
