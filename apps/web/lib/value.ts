import Papa from "papaparse";
import { canonical, safeLink } from "./monitor";
import { validDate } from "./analysis";
import { channel, type Day } from "./traffic";

export type Item = {
  gid: string;
  title: string;
  url: string;
  kind: string;
  links?: string[];
};
export type Budget = {
  ai: number;
  editor: number;
  images: number;
  other: number;
  currency: string;
  margin: number;
};
export type PathStats = {
  clicks: number;
  sessions: number;
  carts: number;
  buyers: number;
  direct: number;
  assisted: number;
  orders: number;
};
export type Trail = {
  url: string;
  total: PathStats;
  products: { url: string; stats: PathStats }[];
};
export type Journey = { currency: string; rows: number; articles: Trail[] };
export const header = [
  "day",
  "article",
  "product",
  "session",
  "clicks",
  "cart",
  "order",
  "revenue",
  "currency",
  "credit",
];
export const tiers = [
  "高流量 · 高转化",
  "转化优化",
  "潜力内容",
  "待评估",
  "数据不足",
];
export const advice = [
  "维护排名，扩展相邻主题，核对利润。",
  "检查商品推荐、价格和行动按钮。",
  "增强内链，围绕高转化意图扩写。",
  "核实搜索意图，考虑更新或合并。",
  "补齐日报，检查购买会话率和样本量。",
];
export class DataError extends Error {}
export function budget(input: unknown): Budget {
  const b = input as Budget;
  if (
    !b ||
    typeof b.currency !== "string" ||
    !/^[A-Z]{3}$/.test(b.currency) ||
    !Number.isFinite(b.margin) ||
    b.margin < 0 ||
    b.margin > 100 ||
    [b.ai, b.editor, b.images, b.other].some(
      (n) =>
        !Number.isFinite(n) ||
        n < 0 ||
        n > 1e7 ||
        Math.abs(n * 100 - Math.round(n * 100)) > 1e-5,
    )
  )
    throw new DataError("请检查成本、币种与毛利率。");
  return {
    ai: b.ai,
    editor: b.editor,
    images: b.images,
    other: b.other,
    margin: b.margin,
    currency: b.currency,
  };
}
export function roi(b: Budget, revenue: number | null, currency: string) {
  const cost = b.ai + b.editor + b.images + b.other;
  const profit =
    revenue != null && currency === b.currency
      ? (revenue * b.margin) / 100
      : null;
  return {
    cost,
    profit,
    roi: profit == null || !cost ? null : (100 * (profit - cost)) / cost,
  };
}
// Link identity is the product, irrespective of its variant or collection path.
export function identity(raw: string, origin: string) {
  const url = safeLink(raw);
  if (!url || new URL(url).origin !== origin) return "";
  const path = new URL(url).pathname
    .replace(/\/$/, "")
    .replace(/\/collections\/[^/]+\/products\//, "/products/");
  return origin + (path || "/");
}
function bucket() {
  return {
    clicks: 0,
    sessions: new Set<string>(),
    carts: new Set<string>(),
    buyers: new Set<string>(),
    direct: 0,
    assisted: 0,
    orders: 0,
  };
}
function finish(b: ReturnType<typeof bucket>): PathStats {
  return {
    ...b,
    sessions: b.sessions.size,
    carts: b.carts.size,
    buyers: b.buyers.size,
    direct: b.direct / 100,
    assisted: b.assisted / 100,
  };
}
export function readJourney(
  text: string,
  origin: string,
  items: Item[],
  start: string,
  end: string,
): Journey {
  if (!text || text.length > 1500000)
    throw new DataError("请上传 1.5 MB 以内的 UTF-8 CSV。");
  const { data, errors } = Papa.parse<string[]>(text.replace(/^\uFEFF/, ""), {
    skipEmptyLines: "greedy",
    delimiter: ",",
  });
  if (
    errors.length ||
    data.length < 2 ||
    data.length > 10001 ||
    JSON.stringify(data.shift()) !== JSON.stringify(header)
  )
    throw new DataError("请按模板提供 1 至 10000 行路径记录。");
  const catalog = new Map(items.map((x) => [identity(x.url, origin), x.kind]));
  const orders = new Set<string>(),
    rows = new Set<string>();
  const grouped = new Map<
    string,
    {
      total: ReturnType<typeof bucket>;
      products: Map<string, ReturnType<typeof bucket>>;
    }
  >();
  let currency = "";
  for (const [i, row] of data.entries()) {
    const [day, a, p, s, n, cart, order, money, unit, credit] = row;
    const fail = (reason: string) => {
      throw new DataError("第 " + (i + 2) + " 行" + reason);
    };
    if (
      row.length !== header.length ||
      !validDate(day) ||
      day < start ||
      day > end
    )
      fail("日期或列数不符。");
    const article = identity(a, origin),
      product = identity(p, origin);
    if (
      !article ||
      !product ||
      catalog.get(article) !== "博客文章" ||
      catalog.get(product) !== "商品"
    )
      fail("需要当前店铺已同步的文章和商品网址。");
    if (
      !/^[\w-]{1,96}$/.test(s) ||
      !/^\d{1,6}$/.test(n) ||
      !Number(n) ||
      !["0", "1"].includes(cart)
    )
      fail("会话代号、点击次数或加购标记无效。");
    if (!/^[A-Z]{3}$/.test(unit) || (currency && currency !== unit))
      fail("币种不一致。");
    currency = unit;
    if (order) {
      if (!/^[\w-]{1,96}$/.test(order) || orders.has(order))
        fail("订单代号重复或无效，每个订单只能归给一条路径。");
      if (
        !["direct", "assist"].includes(credit) ||
        !/^\d{1,8}(\.\d{1,2})?$/.test(money)
      )
        fail("请填写收入及 direct 或 assist。");
      orders.add(order);
    } else if (credit || (money && Number(money) !== 0))
      fail("无订单时不能指定收入或归因。");
    const key = JSON.stringify([article, product, s]);
    if (rows.has(key)) fail("同会话、文章和商品路径重复，请先合并。");
    rows.add(key);
    let g = grouped.get(article);
    if (!g) {
      g = { total: bucket(), products: new Map() };
      grouped.set(article, g);
    }
    const child = g.products.get(product) ?? bucket();
    g.products.set(product, child);
    for (const b of [child, g.total]) {
      b.clicks += Number(n);
      b.sessions.add(s);
      if (cart === "1") b.carts.add(s);
      if (order) {
        b.buyers.add(s);
        b.orders++;
        b[credit === "direct" ? "direct" : "assisted"] += Math.round(
          Number(money) * 100,
        );
      }
    }
  }
  return {
    currency,
    rows: data.length,
    articles: Array.from(grouped, ([url, g]) => ({
      url,
      total: finish(g.total),
      products: Array.from(g.products, ([url, b]) => ({
        url,
        stats: finish(b),
      })),
    })),
  };
}

export function valueBoard(
  origin: string,
  items: Item[],
  days: Day[],
  expected: number,
  costs: { gid: string; budget: Budget }[],
  journey: Journey | null,
) {
  const pages = new Map(items.map((p) => [identity(p.url, origin), p]));
  const articles = items.filter(
    (p) => p.kind === "博客文章" && identity(p.url, origin),
  );
  const metrics = new Map(
    articles.map((a) => [
      canonical(a.url),
      {
        sessions: 0,
        buyers: 0,
        ai: 0,
        rateKnown: true,
        revenue: 0,
        clicks: 0,
        impressions: 0,
        gsc: false,
        ga: false,
      },
    ]),
  );
  const ga = days.filter((d) => d.kind === "ga4"),
    gsc = days.filter((d) => d.kind === "overall");
  const zones = new Set(ga.map((d) => d.payload.zone || "")),
    currencies = new Set(ga.map((d) => d.payload.currency || ""));
  const unit = currencies.size === 1 ? [...currencies][0] : "";
  const currency = /^[A-Z]{3}$/.test(unit) ? unit : "";
  const complete =
    ga.length === expected &&
    zones.size === 1 &&
    !zones.has("") &&
    ga.every((d) => !d.payload.limited && d.payload.visits?.length);
  for (const day of ga)
    for (const v of day.payload.visits ?? []) {
      const t = metrics.get(v.url);
      if (!t) continue;
      t.ga = true;
      t.sessions += v.sessions;
      t.revenue += v.revenue;
      if (!["其他来源", "无法归因"].includes(channel(v.source, v.medium)))
        t.ai += v.sessions;
      if (v.purchaseRate == null && v.sessions) t.rateKnown = false;
      else t.buyers += v.sessions * (v.purchaseRate ?? 0);
    }
  for (const d of gsc)
    for (const v of d.payload.pages ?? []) {
      const t = metrics.get(v.url);
      if (!t) continue;
      t.gsc = true;
      t.clicks += v.clicks;
      t.impressions += v.impressions;
    }
  const byUrl = new Map(journey?.articles.map((t) => [t.url, t]));
  const budgets = new Map(costs.map((c) => [c.gid, c.budget]));
  const rows = articles.map((a) => {
    const t = metrics.get(canonical(a.url))!;
    const trail = byUrl.get(identity(a.url, origin));
    const paths = new Map(trail?.products.map((p) => [p.url, p.stats]));
    const links = new Set(
      (a.links ?? []).map((u) => identity(u, origin)).filter(Boolean),
    );
    const targets = Array.from(new Set([...links, ...paths.keys()])).map(
      (url) => {
        const page = pages.get(url);
        return {
          url,
          title: page?.title || new URL(url).pathname,
          kind:
            page?.kind ||
            (paths.has(url) || /\/products\/[^/]+$/.test(new URL(url).pathname)
              ? "商品"
              : /\/collections\/[^/]+$/.test(new URL(url).pathname)
                ? "系列"
                : "其他内链"),
          linked: links.has(url),
          stats: paths.get(url) ?? null,
        };
      },
    );
    const rate =
      complete && t.rateKnown && t.sessions
        ? (t.buyers / t.sessions) * 100
        : null;
    return {
      gid: a.gid,
      title: a.title,
      url: a.url,
      budget: budgets.get(a.gid) ?? null,
      parsed: !!a.links,
      targets,
      trail: trail?.total ?? null,
      clicks: t.gsc ? t.clicks : null,
      impressions: t.gsc ? t.impressions : null,
      sessions: t.ga ? t.sessions : null,
      ai: t.ga ? t.ai : null,
      revenue: t.ga && currency && complete ? t.revenue : null,
      rate,
    };
  });
  return {
    origin,
    currency,
    complete,
    zone: zones.size === 1 ? [...zones][0] : "",
    days: expected,
    ga: ga.length,
    gsc: gsc.length,
    unit: journey?.currency ?? "",
    imports: journey?.rows ?? 0,
    rows,
  };
}
export type ValueBoard = ReturnType<typeof valueBoard>;
export function tier(
  r: ValueBoard["rows"][number],
  traffic: number,
  rate: number,
) {
  if (r.rate === null || r.sessions === null || r.sessions < 10) return 4;
  return (r.sessions >= traffic ? 0 : 2) + (r.rate >= rate ? 0 : 1);
}
