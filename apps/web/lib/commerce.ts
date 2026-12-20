import { canonical, safeLink } from "./monitor";
import { channel, shift, type Payload, type Visit } from "./traffic";

export type Dates = { end: string; days: number };
export function range({ end, days }: Dates) {
  return {
    from: shift(end, 1 - 2 * days),
    until: shift(end, -days),
    start: shift(end, 1 - days),
    end,
  };
}
export type Entry = { day: string; payload: Payload };
export type CatalogItem = { url: string; title: string; kind: string };
export type Segment = {
  url: string;
  title: string;
  kind: string;
  group: string;
  current: Stats | null;
  previous: Stats | null;
};
export type Board = ReturnType<typeof prepare>;
type Stats = {
  sessions: number;
  engaged: number;
  purchases: number;
  revenue: number | null;
  carts: number | null;
  checkouts: number | null;
  buySessions: number | null;
};
export function mediumGroup(source: string, medium: string) {
  if (/^google$/i.test(source.trim()) && /^organic$/i.test(medium.trim()))
    return "Google 自然搜索";
  const name = channel(source, medium);
  if (name === "无法归因" || name === "其他来源") return name;
  return "AI · " + name;
}
function combine(a: Stats | null, b: Stats): Stats {
  if (!a) return { ...b };
  const sum = (k: keyof Stats) =>
    a[k] == null || b[k] == null ? null : a[k] + b[k];
  return {
    sessions: a.sessions + b.sessions,
    engaged: a.engaged + b.engaged,
    purchases: a.purchases + b.purchases,
    revenue: sum("revenue"),
    carts: sum("carts"),
    checkouts: sum("checkouts"),
    buySessions: sum("buySessions"),
  };
}
function values(v: Visit): Stats {
  return {
    sessions: v.sessions,
    engaged: v.engaged,
    purchases: v.purchases,
    revenue: v.revenue,
    carts: v.carts ?? null,
    checkouts: v.checkouts ?? null,
    buySessions:
      v.sessions === 0
        ? 0
        : v.purchaseRate == null
          ? null
          : v.sessions * v.purchaseRate,
  };
}
function typeFromPath(url: string) {
  if (!url) return "落地页未知";
  const path = new URL(url).pathname.replace(
    /^\/[a-z]{2}(?:-[a-z]{2})?\//i,
    "/",
  );
  if (/^\/blogs\/[^/]+\/[^/]+\/?$/.test(path)) return "博客文章";
  if (/^\/(?:collections\/[^/]+\/)?products\/[^/]+\/?$/.test(path))
    return "商品";
  if (/^\/collections\/[^/]+\/?$/.test(path)) return "系列";
  return "其他页面";
}
export function prepare(
  origin: string,
  dates: Dates,
  items: CatalogItem[],
  records: Entry[],
) {
  const { from, start, end } = range(dates);
  const key = (u: string) =>
    safeLink(u) && new URL(u).origin === origin ? canonical(u) : "";
  const catalog = new Map(items.map((p) => [key(p.url), p]));
  const segments = new Map<string, Segment>();
  const coverage = { current: 0, previous: 0, limited: 0 };
  const currencies = {
    current: new Set<string>(),
    previous: new Set<string>(),
  };
  const daily: Record<string, Stats | null> = {};
  const zones = new Set<string>();
  for (const { day, payload } of records) {
    if (day < from || day > end) continue;
    const side = day >= start ? "current" : "previous";
    coverage[side]++;
    if (payload.limited) coverage.limited++;
    zones.add(payload.zone ?? "");
    if (payload.visits?.length) currencies[side].add(payload.currency ?? "");
    daily[day] = null;
    for (const v of payload.visits ?? []) {
      const stats = values(v);
      daily[day] = combine(daily[day], stats);
      const url = key(v.url),
        group = mediumGroup(v.source, v.medium);
      const identity = JSON.stringify([url, group]);
      const item = url ? catalog.get(url) : undefined;
      const seg = segments.get(identity) ?? {
        url,
        kind: item?.kind || typeFromPath(url),
        title: item?.title || "",
        group,
        current: null,
        previous: null,
      };
      seg[side] = combine(seg[side], stats);
      segments.set(identity, seg);
    }
  }
  const currency = (codes: Set<string>) =>
    codes.size === 1 && /^[A-Z]{3}$/.test([...codes][0]) ? [...codes][0] : null;
  const current = currency(currencies.current),
    previous = currency(currencies.previous);
  const zone = zones.size === 1 ? [...zones][0] || null : null;
  const comparable =
    !!zone &&
    !coverage.limited &&
    coverage.current === dates.days &&
    coverage.previous === dates.days;
  for (const [day, value] of Object.entries(daily)) {
    if (day < start && !comparable) delete daily[day];
    else if (value && (!current || (day < start && previous !== current)))
      value.revenue = null;
  }
  const rows = Array.from(segments.values());
  for (const row of rows) {
    if (row.current && !current) row.current.revenue = null;
    if (!comparable) row.previous = null;
    else if (row.previous && (!current || previous !== current))
      row.previous.revenue = null;
  }
  return {
    dates,
    coverage,
    daily,
    comparable,
    zone,
    currency: current,
    comparableMoney: comparable && !!current && previous === current,
    rows,
  };
}
export function ratios(s: Stats) {
  return {
    rate:
      s.sessions && s.buySessions != null ? s.buySessions / s.sessions : null,
    perSession: s.sessions && s.revenue != null ? s.revenue / s.sessions : null,
    engagement: s.sessions ? s.engaged / s.sessions : null,
  };
}
export const signals = {
  traffic: "有流量未购买",
  checkout: "有结账未购买",
  sales: "带来购买",
  decline: "收入下降",
};
export type Signal = keyof typeof signals;
export type Filter = {
  kind: string;
  group: string;
  query: string;
  signal: Signal | "";
};
export const initial: Filter = { kind: "", group: "", query: "", signal: "" };
export function summarize(data: Segment[]) {
  let now: Stats | null = null,
    prior: Stats | null = null;
  for (const r of data) {
    if (r.current) now = combine(now, r.current);
    if (r.previous) prior = combine(prior, r.previous);
  }
  return { now, prior };
}
export function analyse(board: Board, filter: Filter) {
  const map = new Map<string, Segment[]>();
  for (const row of board.rows) {
    if (filter.kind && filter.kind !== row.kind) continue;
    if (
      filter.group === "AI"
        ? !row.group.startsWith("AI · ")
        : filter.group && row.group !== filter.group
    )
      continue;
    if (
      !(row.title + " " + row.url)
        .toLowerCase()
        .includes(filter.query.trim().toLowerCase())
    )
      continue;
    const list = map.get(row.url) ?? [];
    list.push(row);
    map.set(row.url, list);
  }
  const all = Array.from(map.values()).map((sources) => {
    const { now, prior } = summarize(sources);
    const { url, title, kind } = sources[0];
    const flags: Signal[] = [];
    if (now) {
      if (!now.purchases && now.sessions >= 100) flags.push("traffic");
      if (!now.purchases && (now.checkouts ?? 0) > 0) flags.push("checkout");
      if (now.purchases > 0) flags.push("sales");
      if (
        prior?.revenue != null &&
        prior.revenue > 0 &&
        now.revenue != null &&
        now.revenue < prior.revenue
      )
        flags.push("decline");
    }
    return { url, title, kind, sources, now, prior, flags };
  });
  const rows = all.filter(
    (r) => r.now && (!filter.signal || r.flags.includes(filter.signal)),
  );
  const totals = summarize(
    (filter.signal ? rows : all).flatMap((r) => r.sources),
  );
  return { rows, ...totals };
}
export type PageRow = ReturnType<typeof analyse>["rows"][number];
