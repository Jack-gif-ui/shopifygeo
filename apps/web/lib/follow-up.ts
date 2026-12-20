import { canonical, safeLink } from "./monitor";
import { shift, type Day } from "./traffic";

export const milestones = [7, 14, 28];
export type Observation = { day: string; result: string; series: string };
export type Measure = {
  clicks: number | null;
  rank: number | null;
  revenue: number | null;
  sessions: number | null;
  citations: number | null;
};
export type Baseline = {
  day: string;
  url: string;
  scope: string;
  before: Snapshot[];
  done: number[];
};
export type Snapshot = ReturnType<typeof snapshot>;
export function snapshot(
  url: string,
  end: string,
  size: number,
  records: Day[],
  samples: Observation[],
) {
  const start = shift(end, 1 - size);
  const inside = (day: string) => day >= start && day <= end;
  const same = (v: string) => safeLink(v) && canonical(v) === url;
  let clicks = 0,
    weighted = 0,
    ranked = 0,
    impressions = 0,
    revenue = 0,
    sessions = 0;
  const currencies = new Set<string>(),
    zones = new Set<string>(),
    google = new Set<string>(),
    analytics = new Set<string>();
  for (const { day, kind, payload: p } of records) {
    if (!inside(day) || p.limited) continue;
    if (kind === "overall")
      for (const row of p.pages ?? []) {
        if (!same(row.url)) continue;
        google.add(day);
        clicks += row.clicks;
        impressions += row.impressions;
        if (row.position != null) {
          weighted += row.position * row.impressions;
          ranked += row.impressions;
        }
      }
    if (kind === "ga4")
      for (const v of p.visits ?? []) {
        if (!same(v.url)) continue;
        analytics.add(day);
        currencies.add(p.currency ?? "");
        zones.add(p.zone ?? "");
        revenue += v.revenue;
        sessions += v.sessions;
      }
  }
  const zone = zones.size === 1 ? [...zones][0] : "";
  const currency = currencies.size === 1 ? [...currencies][0] : "";
  const valid = samples.filter(
    (s) => inside(s.day) && ["hit", "miss"].includes(s.result),
  );
  const values: Measure = {
    clicks: google.size === size ? clicks : null,
    rank:
      google.size === size && ranked && ranked === impressions
        ? weighted / ranked
        : null,
    revenue:
      analytics.size === size && zone && /^[A-Z]{3}$/.test(currency)
        ? revenue
        : null,
    sessions: analytics.size === size && zone ? sessions : null,
    citations: valid.length
      ? valid.filter((s) => s.result === "hit").length
      : null,
  };
  return {
    start,
    end,
    values,
    currency,
    zone,
    valid: valid.length,
    series: valid.map((s) => s.series).sort(),
    google: google.size,
    ga: analytics.size,
  };
}
export const measureNames = {
  clicks: "搜索点击",
  rank: "平均排名",
  sessions: "落地会话",
  citations: "引用命中",
  revenue: "购买收入",
};
export function compare(before: Snapshot, after: Snapshot) {
  return (Object.keys(measureNames) as (keyof Measure)[]).map((key) => {
    const a = before.values[key],
      b = after.values[key];
    const comparable =
      key === "citations"
        ? JSON.stringify(before.series) === JSON.stringify(after.series)
        : key === "revenue"
          ? before.zone === after.zone && before.currency === after.currency
          : key === "sessions"
            ? before.zone === after.zone
            : true;
    const delta =
      a == null || b == null || !comparable
        ? null
        : (b - a) * (key === "rank" ? -1 : 1);
    const label =
      delta === null
        ? "数据不足"
        : Math.abs(delta) < (key === "rank" ? 0.5 : Math.abs(a!) * 0.05) ||
            delta === 0
          ? "无明显变化"
          : delta > 0
            ? "改善"
            : "恶化";
    const change =
      delta == null
        ? null
        : key === "rank"
          ? delta
          : a
            ? (delta / Math.abs(a)) * 100
            : null;
    return { key, name: measureNames[key], a, b, label, change };
  });
}
export function schedule(b: Baseline, today: string) {
  return milestones.map((size) => {
    const day = shift(b.day, size),
      ready = shift(day, 3);
    return {
      size,
      day,
      ready,
      due: today >= day,
      complete: today >= ready,
      done: b.done.includes(size),
    };
  });
}
