import { range, ratios, summarize } from "./commerce";
import { safeLink } from "./monitor";
import { buildSuggestions, type Inputs } from "./suggestions";
import { shift } from "./traffic";

export const metricNames = {
  clicks: "搜索点击",
  sessions: "访问会话",
  rate: "购买会话率",
  revenue: "购买收入",
};
export type Metric = keyof typeof metricNames;
export type Overview = ReturnType<typeof summarizeStore>;
export type Values = Record<Metric, number | null>;

function samples(input: Inputs) {
  const { today, dates, origin } = input;
  const { start, from } = range({ ...dates, end: today });
  const current = { hits: 0, valid: 0, excluded: 0 },
    previous = { ...current };
  for (const s of input.samples) {
    const day = s.at.slice(0, 10);
    if (
      day < from ||
      day > today ||
      !safeLink(s.target) ||
      new URL(s.target).origin !== origin
    )
      continue;
    const period = day >= start ? current : previous;
    if (s.result !== "hit" && s.result !== "miss") {
      period.excluded++;
      continue;
    }
    period.valid++;
    if (s.result === "hit") period.hits++;
  }
  return { current, previous, start };
}

export function summarizeStore(
  input: Inputs,
  report = buildSuggestions(input),
  tasks: { suggestionUrl: string | null; state: string }[] = [],
) {
  const { dates, today, commerce, search } = input;
  const { start, from } = range(dates);
  const pages = search?.pages,
    ai = search?.ai;
  const { now, prior } = summarize(commerce?.rows ?? []);
  const referrals = summarize(
    commerce?.rows.filter((r) => r.group.startsWith("AI · ")) ?? [],
  );
  const clicksComparable = !!pages?.previousSummary;
  const read = (
    clicks: number | undefined,
    stats: typeof now | undefined,
  ): Values => ({
    clicks: clicks ?? null,
    sessions: stats?.sessions ?? null,
    rate: stats ? ratios(stats).rate : null,
    revenue: stats?.revenue ?? null,
  });
  const daily = Array.from({ length: dates.days }, (_, i) => {
    const day = shift(start, i),
      before = shift(from, i);
    return {
      day,
      before,
      current: read(pages?.daily[day] ?? undefined, commerce?.daily[day]),
      previous: read(
        clicksComparable ? (pages?.daily[before] ?? undefined) : undefined,
        commerce?.daily[before],
      ),
    };
  });
  const linked = new Map(tasks.map((t) => [t.suggestionUrl, t.state]));
  const rows = report.items.map(({ url, title, priority, reasons }) => ({
    url,
    title,
    priority,
    reason: reasons[0],
    state: linked.get(url) ?? null,
  }));
  return {
    dates,
    today,
    daily,
    current: read(pages?.summary?.clicks, now),
    previous: read(pages?.previousSummary?.clicks, prior),
    currency: commerce?.currency ?? null,
    zone: commerce?.zone ?? null,
    impressions: pages?.summary?.impressions ?? null,
    purchases: now?.purchases ?? null,
    aiSearch: ai?.summary?.clicks ?? null,
    aiDays: ai?.current ?? 0,
    aiLimited: !!ai?.limited,
    aiSessions: referrals.now?.sessions ?? null,
    samples: samples(input),
    coverage: report.coverage,
    notes: report.notes,
    searchBound: !!pages,
    analyticsBound: !!commerce,
    partialSearch: !!pages && (pages.current < dates.days || !!pages.limited),
    partialGA:
      !!commerce &&
      (commerce.coverage.current < dates.days || !!commerce.coverage.limited),
    total: report.total,
    // Prioritize outstanding pages without changing the ranking within either group.
    pages: [
      ...rows.filter((r) => r.state === null),
      ...rows.filter((r) => r.state !== null),
    ].slice(0, 4),
  };
}
