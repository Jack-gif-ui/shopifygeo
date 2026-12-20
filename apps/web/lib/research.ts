import Papa from "papaparse";
import { markets, safeLink, type Market } from "./monitor";
import type { Search } from "./traffic";

export type Result = {
  rank: number;
  title: string;
  url: string;
  snippet: string;
};
export type Payload = {
  rows: Result[];
  questions: string[];
  related: string[];
};
export type Snap = Payload & {
  at: string;
  source: "manual" | "google" | "demo";
};
export type Term = {
  id: string;
  keyword: string;
  market: Market;
  device: "desktop" | "mobile";
  history: Snap[];
};
export type ResearchData = {
  host: string;
  domains: string[];
  terms: Term[];
  queries: (Search & { term: string })[];
  products: string[];
  period: string;
  limit: number;
  remaining: number;
};
export class InputError extends Error {}
export function clean(s: unknown) {
  return typeof s === "string"
    ? s.normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase()
    : "";
}
export function hostOf(value: unknown) {
  if (typeof value !== "string" || !value.trim()) return "";
  const u = safeLink(value.includes("://") ? value : "https://" + value.trim());
  if (!u) return "";
  const name = new URL(u).hostname.replace(/^www\./, "").replace(/\.$/, "");
  return name.length <= 253 &&
    /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]+$/.test(name)
    ? name
    : "";
}
export const matches = (host: string, domain: string) =>
  !!domain && (host === domain || host.endsWith("." + domain));
export function domainsAfter(
  host: string,
  domains: string[],
  value: unknown,
  remove = false,
) {
  const name = hostOf(value);
  if (!name) throw new InputError("请输入完整网站域名。");
  if (remove) return domains.filter((d) => d !== name);
  if ([host, ...domains].some((d) => matches(name, d) || matches(d, name)))
    throw new InputError("已包含这个网站或其上级、下级域名。");
  if (domains.length >= 10) throw new InputError("每店最多跟踪 10 个竞品。");
  return [...domains, name];
}
export function newTerm(
  keyword: unknown,
  market: unknown,
  device: unknown,
  terms: { keyword: string; market: string; device: string }[],
) {
  const k = clean(keyword);
  if (
    !k ||
    k.length > 180 ||
    k.includes("\0") ||
    typeof market !== "string" ||
    !Object.hasOwn(markets, market) ||
    (device !== "desktop" && device !== "mobile")
  )
    throw new InputError("请检查市场、设备和关键词（最多 180 字符）。");
  if (
    terms.some(
      (t) => t.keyword === k && t.market === market && t.device === device,
    )
  )
    throw new InputError("当前市场和设备下已有这个词。");
  if (terms.length >= 60) throw new InputError("每店最多跟踪 60 个词。");
  return { keyword: k, market: market as Market, device } as const;
}
export function manual(value: unknown): Payload {
  if (typeof value !== "string" || value.length > 50000 || value.includes("\0"))
    throw new InputError("请检查 CSV 格式和长度。");
  const { data, errors } = Papa.parse<string[]>(value.trim(), {
    skipEmptyLines: "greedy",
    delimiter: ",",
  });
  if (/^(rank|排名)$/i.test(data[0]?.[0]?.trim())) data.shift();
  if (errors.length || !data.length || data.length > 10)
    throw new InputError("请提供 1–10 行有效的 CSV 数据。");
  const used = new Set<number>();
  const rows = data.map((r, i) => {
    const rank = Number(r[0]),
      title = r[1]?.trim(),
      url = safeLink(r[2]);
    if (
      r.length !== 3 ||
      !Number.isInteger(rank) ||
      rank < 1 ||
      rank > 10 ||
      used.has(rank) ||
      !title ||
      title.length > 300 ||
      !hostOf(url)
    )
      throw new InputError(
        "第 " + (i + 1) + " 条有误，请检查排名（1–10 且不重复）、标题和网址。",
      );
    used.add(rank);
    return { rank, title, url, snippet: "" };
  });
  return {
    rows: rows.sort((a, b) => a.rank - b.rank),
    questions: [],
    related: [],
  };
}
export function intent(word: string) {
  if (
    /\b(vs|compare|comparison|versus|best|reviews?|difference)\b|对比|区别/i.test(
      word,
    )
  )
    return "对比";
  if (
    /\b(how|why|what|guide|size|length|tips|care)\b|如何|怎么|指南/i.test(word)
  )
    return "指南";
  if (
    /\b(buy|order|cheap|price|sale|shop|custom|discount)\b|价格|购买/i.test(
      word,
    )
  )
    return "购买";
  return "探索";
}
export const best = (snap: Snap | undefined, domain: string) =>
  snap?.rows.find((r) => matches(hostOf(r.url), domain))?.rank;
export const place = (snap: Snap | undefined, domain: string) => {
  const rank = best(snap, domain);
  return rank
    ? "#" + rank
    : !snap
      ? "未采样"
      : snap.rows.length === 10
        ? "前十外"
        : "样本未见";
};
export function movement(t: Term, host: string) {
  const [latest, ...past] = t.history,
    prev = past.find((s) => s.source === latest.source);
  const a = best(latest, host),
    b = best(prev, host);
  if (a && b) return a === b ? "持平" : a < b ? "↑ " + (b - a) : "↓ " + (a - b);
  if (a && prev?.rows.length === 10) return "新进前十";
  if (b && latest.rows.length === 10) return "跌出前十";
  return "—";
}
export function compare(terms: Term[], host: string, domain: string) {
  const samples = terms.filter((t) => t.history.length);
  const hits = samples.filter((t) => best(t.history[0], domain));
  const ahead = hits.filter((t) => {
    const s = t.history[0],
      a = best(s, host);
    return a ? best(s, domain)! < a : s.rows.length === 10;
  });
  return {
    samples: samples.length,
    hits: hits.length,
    ahead,
    top: hits.filter((t) => best(t.history[0], domain)! <= 3).length,
  };
}
export function resultKind(url: string) {
  const path = new URL(url).pathname.toLowerCase();
  if (/\/(products?|p|item)\//.test(path)) return "商品";
  if (/\/(collections?|category|categories|shop)\//.test(path)) return "系列";
  if (/\/(blogs?|guides?|articles?|learn|journal)\//.test(path)) return "文章";
  return "其他";
}
export function breakdown(s: Snap, host: string) {
  const totals = new Map<string, number>();
  for (const row of s.rows) {
    const k = resultKind(row.url);
    totals.set(k, (totals.get(k) ?? 0) + 1);
  }
  const counts = [...totals].sort((a, b) => b[1] - a[1]);
  const [lead, n] = counts[0];
  const own = s.rows.find((r) => matches(hostOf(r.url), host));
  const advice: Record<string, string> = {
    商品: "商品页占多数，优先核对商品标题、规格和购买条件。",
    系列: "系列页占多数，优先完善分类、筛选与选购说明。",
    文章:
      own && resultKind(own.url) === "商品"
        ? "文章占多数，本店排名最高的是商品页。可写一篇选购指南，并链接到对应商品。"
        : "文章占多数，可围绕买家的主要问题补充指南或对比内容。",
  };
  return {
    counts,
    tip:
      s.rows.length < 5
        ? "可用结果较少，补充样本后再决定页面类型。"
        : (n > s.rows.length / 2 && advice[lead]) ||
          "页面类型混合或路径难以识别，请先核对排名靠前的页面。",
  };
}
export function draftSeed(t: Term) {
  const topic = t.keyword[0].toUpperCase() + t.keyword.slice(1);
  const focus: Record<string, string> = {
    对比: "Compare the key differences side by side\nWhich option suits each buyer and why?",
    指南: "Explain the steps with a worked example\nCommon mistakes and how to avoid them",
    购买: "What to check before ordering\nCompare available product options and constraints",
    探索: "Explain the main styles and use cases\nHow to narrow down the options",
  };
  return {
    keyword: t.keyword,
    title: topic,
    outline: [
      "Answer the search question in one paragraph",
      focus[intent(t.keyword)],
      "Check specifications against the product page",
      ...(t.history[0]?.questions.slice(0, 3) ?? []),
    ].join("\n"),
  };
}
export const seedKey = (id?: string) =>
  "shopifygeo.research.v07." + (id || "heyice");
