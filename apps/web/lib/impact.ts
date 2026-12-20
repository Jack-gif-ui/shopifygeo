import { aggregate, kinds, shift, type Day, type Kind } from "./traffic";
import { canonical, safeLink } from "./monitor";
export type Change = { id: string; day: string; note: string };
export type Article = {
  gid: string;
  url: string;
  title: string;
  published: string;
  fromStudio: boolean;
  changes: Change[];
};
export type Window = { start: string; end: string };
export type Event = { day: string; note: string; publication: boolean };
export type Evidence = {
  day: string;
  channel: string;
  source: string;
  question: string;
  answer?: string;
  result: string;
  links: string[];
};
export type Input = {
  days: Day[];
  samples: Evidence[];
  csv: {
    start: string;
    end: string;
    scope: string;
    rows: { url: string; clicks: number; impressions: number }[];
  }[];
};
export function windows(event: Event, size: number) {
  const first = shift(event.day, event.publication ? 1 : -size);
  return [
    { start: first, end: shift(first, size - 1) },
    {
      start: shift(event.day, event.publication ? size + 1 : 1),
      end: shift(event.day, event.publication ? size * 2 : size),
    },
  ] as const;
}
export function events(a: Article): (Event & { id: string })[] {
  return [
    ...a.changes.map((c) => ({ ...c, publication: false })),
    ...(a.published
      ? [
          {
            id: "publication",
            day: a.published,
            note: "首次观察发布表现",
            publication: true,
          },
        ]
      : []),
  ];
}
export const metrics = [
  ["impressions", "搜索曝光", "overall"],
  ["clicks", "搜索点击", "overall"],
  ["ctr", "搜索点击率", "overall"],
  ["aiImpressions", "其中 AI 搜索曝光", "generativeAi"],
  ["aiClicks", "其中 AI 搜索点击", "generativeAi"],
  ["sessions", "落地会话", "ga4"],
  ["aiSessions", "可识别 AI 会话", "ga4"],
  ["purchases", "购买次数", "ga4"],
  ["aiPurchases", "AI 来源购买次数", "ga4"],
  ["revenue", "购买收入", "ga4"],
  ["aiRevenue", "AI 来源购买收入", "ga4"],
] as const;
export type Metric = (typeof metrics)[number][0];
export type Point = {
  day: string;
  clicks?: number;
  aiClicks?: number;
  sessions?: number;
  aiSessions?: number;
};
export function summarize(
  url: string,
  w: Window,
  input: Input,
  cutoff: string,
) {
  const key = canonical(url),
    origin = new URL(key).origin;
  const same = (link: string) => !!safeLink(link) && canonical(link) === key;
  const size =
    Math.round((Date.parse(w.end) - Date.parse(w.start)) / 86400000) + 1;
  const inside = (day: string) =>
    day >= w.start && day <= w.end && day <= cutoff;
  const points: Point[] = Array.from({ length: size }, (_, i) => ({
    day: shift(w.start, i),
  }));
  const coverage = {} as Record<
    Kind,
    {
      days: number;
      rows: number;
      csv: boolean;
      limited: boolean;
      complete: boolean;
    }
  >;
  const days: Day[] = [];
  for (const kind of kinds) {
    const records = input.days.filter((r) => r.kind === kind && inside(r.day));
    const c = (coverage[kind] = {
      days: records.length,
      rows: 0,
      csv: false,
      limited: records.some((r) => r.payload.limited),
      complete: false,
    } as (typeof coverage)[Kind]);
    for (const r of records) {
      const p = r.payload;
      const payload =
        kind === "ga4"
          ? {
              visits: p.visits?.filter((v) => same(v.url)),
              currency: p.currency,
              zone: p.zone,
            }
          : { pages: p.pages?.filter((v) => same(v.url)) };
      if (payload.pages?.length || payload.visits?.length) c.rows++;
      days.push({ ...r, payload });
    }
    const csv = input.csv.find(
      (s) => s.scope === kind && s.start === w.start && s.end === w.end,
    );
    if (csv && kind !== "ga4" && !records.length && w.end <= cutoff) {
      const pages = csv.rows.filter((r) => same(r.url));
      days.push({ day: "CSV", updatedAt: "", kind, payload: { pages } });
      c.csv = true;
      c.rows = pages.length ? 1 : 0;
    }
    c.complete =
      !c.limited && (c.csv ? !!c.rows : c.rows === size && c.days === size);
  }
  const report = aggregate(origin, [], days, []);
  const v = report.totals;
  for (const r of report.trend) {
    const p = points.find((x) => x.day === r.day);
    if (!p) continue;
    if (r.overall) p.clicks = r.overall.clicks;
    if (r.generativeAi) p.aiClicks = r.generativeAi.clicks;
    if (r.ga4) {
      p.sessions = r.ga4.sessions;
      p.aiSessions = r.ai?.sessions;
    }
  }
  const values: Partial<Record<Metric, number>> = {
    impressions: v.overall?.impressions,
    clicks: v.overall?.clicks,
    ctr: v.overall?.impressions
      ? (100 * v.overall.clicks) / v.overall.impressions
      : undefined,
    aiImpressions: v.generativeAi?.impressions,
    aiClicks: v.generativeAi?.clicks,
    sessions: v.ga4?.sessions,
    aiSessions: v.ai?.sessions,
    purchases: v.ga4?.purchases,
    aiPurchases: v.ai?.purchases,
    revenue: report.currency ? v.ga4?.revenue : undefined,
    aiRevenue: report.currency ? v.ai?.revenue : undefined,
  };
  const samples = input.samples.filter((s) => inside(s.day));
  const valid = samples.filter(
    (s) => s.result === "hit" || s.result === "miss",
  );
  const citations = valid
    .filter((s) => s.links.some(same))
    .map(({ day, channel, question, source, links, answer }) => ({
      link: links.find(same)!,
      excerpt: answer?.slice(0, 480),
      day,
      channel,
      question,
      source,
    }));
  const sources = report.sources
    .filter((s) => !["其他来源", "无法归因"].includes(s.group))
    .map((s) => ({
      name: s.source,
      medium: s.medium,
      sessions: s.stats.sessions,
      purchases: s.stats.purchases,
    }));
  return {
    ...w,
    size,
    points,
    coverage,
    values,
    currency: report.currency,
    zones: report.zones,
    citations,
    sources,
    valid: valid.length,
    excluded: samples.length - valid.length,
    api: valid.filter((s) => s.source === "api").length,
    manual: valid.filter((s) => s.source === "manual").length,
    pending: w.end > cutoff,
  };
}
export type Stats = ReturnType<typeof summarize>;
export type Comparison = {
  before: Stats;
  after: Stats;
  event: Event;
  cutoff: string;
};
export function compareArticle(
  url: string,
  event: Event,
  size: number,
  input: Input,
  cutoff: string,
): Comparison {
  const [a, b] = windows(event, size);
  return {
    before: summarize(url, a, input, cutoff),
    after: summarize(url, b, input, cutoff),
    event,
    cutoff,
  };
}
export function difference(r: Comparison, m: Metric) {
  const { before: a, after: b } = r,
    kind = metrics.find((x) => x[0] === m)![2];
  const x = a.values[m],
    y = b.values[m];
  if (
    x == null ||
    y == null ||
    !a.coverage[kind].complete ||
    !b.coverage[kind].complete ||
    a.coverage[kind].csv !== b.coverage[kind].csv
  )
    return;
  if (
    kind === "ga4" &&
    (a.zones.length > 1 || b.zones.length > 1 || a.zones[0] !== b.zones[0])
  )
    return;
  if ((m === "revenue" || m === "aiRevenue") && a.currency !== b.currency)
    return;
  return Math.round((y - x) * 100) / 100;
}
export function suggestion(r: Comparison) {
  const { after: b } = r;
  if (b.pending) return "观察期尚未结束，等数据齐全后再判断效果。";
  if (
    (difference(r, "clicks") ?? 0) < 0 &&
    (difference(r, "impressions") ?? -1) >= 0
  )
    return "曝光没有减少，点击却在下降。对照搜索词检查标题和摘要是否符合购买意图。";
  if ((difference(r, "sessions") ?? 0) > 0 && b.values.purchases === 0)
    return "会话增加，后期还没有记录到购买。检查商品内链和购买事件设置。";
  if (
    b.citations.length &&
    b.coverage.ga4.complete &&
    b.values.aiSessions === 0
  )
    return "采样发现文章链接，GA4 未识别到 AI 来源会话。请先核对来源标记与落地页路径。";
  if (difference(r, "clicks") == null)
    return "请核对两期的搜索数据覆盖及网址，暂不判断点击变化。";
  if ((difference(r, "clicks") ?? 0) > 0)
    return "搜索点击增加。对照买家问题与带来购买的入口，确定下一篇值得补充的主题。";
  return "核对前后两期的搜索词和引用问题，优先更新缺少商品依据的段落。";
}
export function format(s: Stats, m: Metric) {
  const n = s.values[m];
  if (n == null) return "—";
  return (
    (m === "revenue" || m === "aiRevenue" ? s.currency + " " : "") +
    n.toLocaleString("zh-CN", { maximumFractionDigits: 2 }) +
    (m === "ctr" ? "%" : "")
  );
}
export function delta(r: Comparison, m: Metric) {
  const n = difference(r, m);
  return n == null
    ? "—"
    : (n > 0 ? "+" : "") +
        n.toLocaleString("zh-CN", { maximumFractionDigits: 2 }) +
        (m === "ctr" ? " 个百分点" : "");
}
export const range = (s: Window) => s.start + " 至 " + s.end;
