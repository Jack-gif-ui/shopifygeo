import { validDate } from "./analysis";
import { canonical, safeLink } from "./monitor";

export const aiSearchStart = "2026-05-18";
export const kinds = ["overall", "generativeAi", "ga4"] as const;
export type Kind = (typeof kinds)[number];
export const labels = {
  overall: "Google 搜索（含 AI）",
  generativeAi: "其中 · AI 搜索",
  ga4: "Google Analytics 4",
};
export const shift = (day: string, offset: number) =>
  new Date(Date.parse(day) + offset * 86400000).toISOString().slice(0, 10);
export function recent(now = new Date(), days = 28) {
  const end = shift(now.toISOString().slice(0, 10), -3);
  return { start: shift(end, 1 - days), end };
}
export function period(start: string, end: string) {
  if (
    !validDate(start) ||
    !validDate(end) ||
    end < start ||
    end > new Date().toISOString().slice(0, 10) ||
    Date.parse(end) - Date.parse(start) > 30 * 86400000
  )
    throw Error("dates");
  return Array.from(
    { length: 1 + (Date.parse(end) - Date.parse(start)) / 86400000 },
    (_, i) => shift(start, i),
  );
}
export type Search = { clicks: number; impressions: number; position?: number };
export type Commerce = {
  sessions: number;
  engaged: number;
  events: number;
  purchases: number;
  revenue: number;
};
export type Visit = Commerce & {
  url: string;
  source: string;
  medium: string;
  carts?: number;
  checkouts?: number;
  purchaseRate?: number;
};
export type Payload = {
  pages?: (Search & { url: string })[];
  queries?: (Search & { term: string })[];
  visits?: Visit[];
  users?: number;
  currency?: string;
  zone?: string;
  limited?: boolean;
};
export type Day = {
  day: string;
  kind: Kind;
  payload: Payload;
  updatedAt: string;
};
const agents = new Map([
  ["chatgpt.com", "ChatGPT"],
  ["chat.openai.com", "ChatGPT"],
  ["chatgpt", "ChatGPT"],
  ["gemini.google.com", "Gemini"],
  ["gemini", "Gemini"],
  ["bard.google.com", "Gemini"],
  ["perplexity.ai", "Perplexity"],
  ["perplexity", "Perplexity"],
  ["claude.ai", "Claude"],
  ["copilot.microsoft.com", "Copilot"],
  ["chat.deepseek.com", "DeepSeek"],
  ["grok.com", "Grok"],
]);
export function channel(source: string, medium: string) {
  const key = source
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .split("/")[0]
    .replace(/^www\./, "");
  if (
    !key ||
    [
      "(direct)",
      "(not set)",
      "(other)",
      "(none)",
      "(data not available)",
    ].includes(key)
  )
    return "无法归因";
  if (/^(cpc|ppc|paid.*|display|cpm|email)$/i.test(medium)) return "其他来源";
  return agents.get(key) ?? "其他来源";
}
const zero = (): Commerce => ({
  sessions: 0,
  engaged: 0,
  events: 0,
  purchases: 0,
  revenue: 0,
});
function add(a: Commerce | undefined, b: Commerce) {
  const dest = a ?? zero();
  for (const key of Object.keys(dest) as (keyof Commerce)[])
    dest[key] += b[key];
  return dest;
}
function sum(a: Search | undefined, b: Search): Search {
  if (!a)
    return {
      impressions: b.impressions,
      clicks: b.clicks,
      position: b.position,
    };
  const impressions = a.impressions + b.impressions;
  const position =
    impressions && a.position != null && b.position != null
      ? (a.position * a.impressions + b.position * b.impressions) / impressions
      : undefined;
  return { clicks: a.clicks + b.clicks, impressions, position };
}
type SourceStat = {
  source: string;
  medium: string;
  group: string;
  stats: Commerce;
};
type Row = {
  url: string;
  title: string;
  overall?: Search;
  generativeAi?: Search;
  ga4?: Commerce;
  ai?: Commerce;
  citations?: number;
  apiCitations?: number;
  manualCitations?: number;
};
type Citation = { links: string[]; result: string; source: string };
export function aggregate(
  origin: string,
  catalog: { title: string; url: string }[],
  days: Day[],
  samples: Citation[],
) {
  const pages = new Map<string, Row>(),
    keywords = new Map<string, Search>(),
    sources = new Map<string, SourceStat>();
  const breakdown = new Map<string, typeof sources>();
  const resource = (url: string) => {
    const key = url ? canonical(url) : "";
    let p = pages.get(key);
    if (!p) {
      p = { url: key, title: "" };
      pages.set(key, p);
    }
    return p;
  };
  for (const p of catalog)
    if (safeLink(p.url) && new URL(p.url).origin === origin)
      resource(p.url).title = p.title;
  const totals: Row = { url: "", title: "" };
  const currencies = new Set<string>(),
    zones = new Set<string>();
  const trend = days.map(({ day, kind, payload: p, updatedAt }) => {
    const daily: Row = { url: "", title: "" };
    if (kind !== "ga4") {
      for (const r of p.pages ?? []) {
        const page = resource(r.url);
        page[kind] = sum(page[kind], r);
        totals[kind] = sum(totals[kind], r);
        daily[kind] = sum(daily[kind], r);
      }
      for (const q of p.queries ?? [])
        keywords.set(q.term, sum(keywords.get(q.term), q));
    } else {
      if (p.visits?.length) currencies.add(p.currency ?? "");
      if (p.zone) zones.add(p.zone);
      for (const v of p.visits ?? []) {
        const page = resource(v.url),
          group = channel(v.source, v.medium);
        const k = JSON.stringify([v.source, v.medium]);
        const local = breakdown.get(page.url) ?? new Map<string, SourceStat>();
        breakdown.set(page.url, local);
        for (const map of [sources, local]) {
          const src = map.get(k) ?? {
            source: v.source,
            medium: v.medium,
            group,
            stats: zero(),
          };
          add(src.stats, v);
          map.set(k, src);
        }
        for (const row of [page, totals, daily]) {
          row.ga4 = add(row.ga4, v);
          if (!row.ai) row.ai = zero();
          if (group !== "无法归因" && group !== "其他来源") add(row.ai, v);
        }
      }
    }
    return {
      day,
      kind,
      updatedAt,
      limited: !!p.limited,
      currency: p.currency,
      zone: p.zone,
      users: p.users,
      ...daily,
    };
  });
  const sampled = new Set<string>();
  let hits = 0,
    manual = 0,
    valid = 0;
  for (const s of samples) {
    if (!["hit", "miss"].includes(s.result)) continue;
    valid++;
    sampled.add(s.source);
    const urls = new Set(
      s.links
        .filter((u) => safeLink(u) && new URL(u).origin === origin)
        .map(canonical),
    );
    if (urls.size) {
      hits++;
      if (s.source === "manual") manual++;
    }
    for (const url of urls) {
      const p = resource(url);
      if (s.source === "manual")
        p.manualCitations = (p.manualCitations ?? 0) + 1;
      else p.apiCitations = (p.apiCitations ?? 0) + 1;
      p.citations = (p.citations ?? 0) + 1;
    }
  }
  if (valid) {
    totals.citations = hits;
    for (const p of pages.values())
      if (p.url) {
        p.citations ??= 0;
        if (sampled.has("manual")) p.manualCitations ??= 0;
        if (sampled.has("api")) p.apiCitations ??= 0;
      }
  }
  return {
    totals,
    manual,
    valid,
    trend,
    currency: currencies.size === 1 ? [...currencies][0] || null : null,
    zones: [...zones],
    pages: [...pages.values()]
      .map((p) => ({
        ...p,
        sources: Array.from(breakdown.get(p.url)?.values() ?? []).sort(
          (a, b) => b.stats.sessions - a.stats.sessions,
        ),
      }))
      .sort(
        (a, b) =>
          (b.ga4?.sessions ?? 0) - (a.ga4?.sessions ?? 0) ||
          (b.overall?.clicks ?? 0) - (a.overall?.clicks ?? 0),
      ),
    sources: [...sources.values()].sort(
      (a, b) => b.stats.sessions - a.stats.sessions,
    ),
    keywords: [...keywords]
      .map(([term, stats]) => ({ term, ...stats }))
      .sort((a, b) => b.clicks - a.clicks || b.impressions - a.impressions),
  };
}
