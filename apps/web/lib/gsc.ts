import { shift } from "./traffic";
import { canonical } from "./monitor";

export const groups = ["pages", "terms", "ai"] as const;
export type Group = (typeof groups)[number];
export const groupNames = {
  pages: "页面",
  terms: "关键词 × 页面",
  ai: "Google AI 搜索",
};
export type Point = {
  url: string;
  query?: string;
  country: string;
  device: string;
  clicks: number;
  impressions: number;
  position?: number;
};
export type Slice = {
  day: string;
  kind: Group;
  limited: boolean;
  payload: Point[];
};
export type Filter = {
  end: string;
  size: number;
  country: string;
  device: string;
};
export const supported = (day: string, kind: Group) =>
  kind !== "ai" || day >= "2026-05-18";
export function windows({ end, size }: Filter) {
  return {
    from: shift(end, 1 - size * 2),
    until: shift(end, -size),
    start: shift(end, 1 - size),
    end,
  };
}
export const signals = {
  low: "高曝光低点击率",
  near: "排名 4–20",
  overlap: "多页竞争",
  decay: "点击衰退",
};
export type Signal = keyof typeof signals;
const blank = () => ({ clicks: 0, impressions: 0, weighted: 0, ranked: 0 });
function add(acc: ReturnType<typeof blank>, p: Point) {
  acc.clicks += p.clicks;
  acc.impressions += p.impressions;
  if (p.position != null) {
    acc.weighted += p.impressions * p.position;
    acc.ranked += p.impressions;
  }
}
function metrics(a: ReturnType<typeof blank>) {
  return {
    clicks: a.clicks,
    impressions: a.impressions,
    ctr: a.clicks / a.impressions,
    position: a.ranked === a.impressions ? a.weighted / a.ranked : null,
  };
}
function bucket(url: string, query: string) {
  return { url, query, now: blank(), before: blank(), competition: "" };
}
type Bucket = ReturnType<typeof bucket>;
const init = () => ({
  current: 0,
  previous: 0,
  limited: 0,
  totals: blank(),
  prior: blank(),
  daily: {} as Record<string, number | null>,
  rows: new Map<string, Bucket>(),
});
export const rowLimit = 5000;
export async function analyse(
  source: AsyncIterable<Slice> | Slice[],
  filter: Filter,
  titles = new Map<string, string>(),
) {
  const { start, from, end } = windows(filter);
  const countries = new Set<string>(),
    devices = new Set<string>();
  const stats = { pages: init(), terms: init(), ai: init() };
  const first = new Map<string, Bucket>();
  for await (const { day, kind, payload, limited } of source) {
    if (day < from || day > end || !supported(day, kind)) continue;
    const s = stats[kind],
      current = day >= start;
    if (limited) s.limited++;
    if (current) s.current++;
    else s.previous++;
    const dayStats = blank();
    for (const p of payload) {
      countries.add(p.country);
      devices.add(p.device);
      if (
        (filter.country && filter.country !== p.country) ||
        (filter.device && filter.device !== p.device)
      )
        continue;
      const url = canonical(p.url),
        query = p.query || "";
      const key = JSON.stringify([url, query]);
      let entry = s.rows.get(key);
      if (!entry) {
        entry = bucket(url, query);
        s.rows.set(key, entry);
      }
      add(current ? entry.now : entry.before, p);
      add(dayStats, p);
      if (!current) add(s.prior, p);
      if (current) {
        add(s.totals, p);
        if (kind === "terms") {
          const market = JSON.stringify([query, p.country, p.device]),
            other = first.get(market);
          if (!other) first.set(market, entry);
          else if (other.url !== url)
            entry.competition = other.competition =
              p.country + " · " + p.device;
        }
      }
    }
    s.daily[day] = dayStats.impressions ? dayStats.clicks : null;
  }
  function report(kind: Group) {
    const { current, previous, limited, rows, totals } = stats[kind];
    const comparable =
      current === filter.size && previous === filter.size && !limited;
    const all = Array.from(rows.values())
      .filter((r) => r.now.impressions > 0)
      .sort(
        (a, b) =>
          b.now.impressions - a.now.impressions ||
          a.url.localeCompare(b.url) ||
          a.query.localeCompare(b.query),
      );
    const detail = all
      .slice(0, rowLimit)
      .map(({ url, query, now, before, competition }) => {
        const value = metrics(now),
          prior = comparable && before.impressions ? metrics(before) : null;
        const flags: Signal[] = [];
        if (kind === "pages") {
          if (value.impressions >= 100 && value.ctr < 0.02) flags.push("low");
          if (prior && prior.clicks >= 10 && value.clicks <= prior.clicks * 0.7)
            flags.push("decay");
        }
        if (kind === "terms") {
          if (
            value.position !== null &&
            value.position >= 4 &&
            value.position <= 20
          )
            flags.push("near");
          if (competition) flags.push("overlap");
        }
        return {
          url,
          title: titles.get(url) || "",
          query,
          ...value,
          prior,
          flags,
          competition,
          movement:
            value.position !== null && prior?.position != null
              ? prior.position - value.position
              : null,
        };
      });
    return {
      current,
      previous,
      limited,
      total: all.length,
      detail,
      daily: stats[kind].daily,
      previousSummary:
        comparable && stats[kind].prior.impressions
          ? metrics(stats[kind].prior)
          : null,
      summary: totals.impressions ? metrics(totals) : null,
    };
  }
  return {
    countries: [...countries].sort(),
    devices: [...devices].sort(),
    pages: report("pages"),
    terms: report("terms"),
    ai: report("ai"),
  };
}
export type Board = Awaited<ReturnType<typeof analyse>>;
export type Row = Board["pages"]["detail"][number];
