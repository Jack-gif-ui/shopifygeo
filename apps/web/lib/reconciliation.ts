import { aiSearchStart, shift, type Kind } from "./traffic";
import { canonical, safeLink } from "./monitor";
import type { TrafficReport } from "./server/traffic";

type Snapshot = Pick<
  TrafficReport,
  | "dates"
  | "trend"
  | "site"
  | "property"
  | "csv"
  | "origin"
  | "totals"
  | "pages"
>;
export const sources = {
  overall: "GSC 网页搜索",
  generativeAi: "GSC AI 搜索",
  ga4: "GA4",
};

export function ranges(days: string[]) {
  const result: { from: string; to: string }[] = [];
  for (const day of days) {
    const last = result.at(-1);
    if (last && shift(last.to, 1) === day) last.to = day;
    else result.push({ from: day, to: day });
  }
  return result;
}

export function coverage(report: Snapshot, kind: Kind) {
  const property = kind === "ga4" ? report.property : report.site;
  const dates = report.dates.filter(
    (day) => kind !== "generativeAi" || day >= aiSearchStart,
  );
  const index = new Map(
    report.trend.filter((t) => t.kind === kind).map((t) => [t.day, t]),
  );
  const days = dates.map((day) => {
    const row = property ? index.get(day) : undefined;
    return { day, row, empty: !!row && !row[kind], limited: !!row?.limited };
  });
  const missing = property ? days.filter((d) => !d.row).map((d) => d.day) : [];
  const limited = days.filter((d) => d.limited).map((d) => d.day);
  const empty = days.filter((d) => d.empty).map((d) => d.day);
  const count = days.filter((d) => d.row).length;
  const records = days.flatMap((d) => (d.row ? [d.row] : []));
  const zones = new Set(records.map((d) => d.zone || ""));
  const currencies = new Set(records.map((d) => d.currency || ""));
  const zone =
    kind !== "ga4"
      ? "America/Los_Angeles"
      : zones.size === 1
        ? [...zones][0]
        : "";
  const currency =
    currencies.size === 1 && /^[A-Z]{3}$/.test([...currencies][0])
      ? [...currencies][0]
      : "";
  const reason = !property
    ? "未选择资源"
    : dates.length !== report.dates.length
      ? "部分日期早于 AI 搜索可用时间"
      : missing.length
        ? "缺少 " + missing.length + " 天日报"
        : limited.length
          ? "含受限数据"
          : !count || empty.length === count
            ? "未返回明细"
            : empty.length
              ? "含无明细日期，待核实"
              : !zone
                ? "时区缺失或不一致"
                : "";
  return {
    kind,
    property,
    days,
    count,
    missing,
    empty,
    limited,
    zone,
    currency,
    reason,
    csv: report.csv.includes(kind),
  };
}

export function reconcile(
  report: Snapshot,
  kind: Kind,
  page: string,
  values: string[],
) {
  const c = coverage(report, kind);
  const url = page.trim() ? safeLink(page) : "";
  if (page.trim() && (!url || new URL(url).origin !== report.origin))
    throw Error("请输入当前店铺主域名下的完整网址。");
  const target = url ? canonical(url) : "";
  const row = target
    ? report.pages.find((p) => p.url === target)
    : report.totals;
  const search = kind !== "ga4" ? row?.[kind] : undefined;
  const items =
    kind === "ga4"
      ? ([
          ["会话数", row?.ga4?.sessions],
          ["购买收入", row?.ga4?.revenue],
        ] as const)
      : ([
          ["点击次数", search?.clicks],
          ["曝光次数", search?.impressions],
        ] as const);
  const metrics = items.map(([label, current], i) => {
    const money = kind === "ga4" && i === 1;
    const raw = values[i]?.trim() ?? "";
    const external = raw ? Number(raw) : null;
    if (
      external !== null &&
      (!(money ? /^-?\d+(?:\.\d{1,2})?$/ : /^\d+$/).test(raw) ||
        Math.abs(external) > Number.MAX_SAFE_INTEGER / (money ? 100 : 1))
    )
      throw Error("请检查" + label + "的输入格式。");
    const reason =
      c.reason ||
      (money && !c.currency
        ? "币种缺失或不一致"
        : current == null
          ? "此网址无明细"
          : "");
    const local =
      c.csv || !c.property || current == null || (money && !c.currency)
        ? null
        : money
          ? Math.round((current + Number.EPSILON) * 100) / 100
          : current;
    const delta =
      reason || local === null || external === null
        ? null
        : Math.round((local - external) * 100) / 100;
    return {
      label,
      local,
      external,
      reason,
      delta,
      rate:
        delta !== null && external !== null && external !== 0
          ? (delta / Math.abs(external)) * 100
          : null,
    };
  });
  return { target, metrics };
}
