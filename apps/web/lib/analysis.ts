import type { CatalogPage, Observation } from "@/generated/prisma/client";
import type { SearchRow } from "./csv";
export type PageData = Omit<
  CatalogPage,
  "shopId" | "aliases" | "active" | "articleLinks"
>;
export type Sample = Omit<Observation, "shopId" | "createdAt">;
export const scopeText = (s: string) =>
  s === "generativeAi" ? "生成式 AI 搜索" : "整体搜索";
export type Report = {
  scope: string;
  start: string;
  end: string;
  source: string;
  rows: SearchRow[];
};
export type Desk = {
  citations: Record<
    string,
    { channel: string; question: string; source: string; date: string }[]
  >;
  google: {
    unified?: boolean;
    configured: boolean;
    site: string | null;
    callback: string;
  };
  at: string | null;
  pages: (PageData & { aliases: string[]; active: boolean })[];
  samples: Sample[];
  periods: Omit<Report, "rows">[];
  report: Report | null;
  previous: Report | null;
};
export const engines = [
  "Google AI Overviews",
  "Google AI Mode",
  "Gemini",
  "ChatGPT",
];
export function validDate(s: unknown): s is string {
  return (
    typeof s === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(s) &&
    Number.isFinite(Date.parse(s)) &&
    new Date(s).toISOString().slice(0, 10) === s &&
    Date.parse(s) < Date.now() + 86400000
  );
}
export function previousPeriod(r: Pick<Report, "start" | "end">) {
  const start = Date.parse(r.start),
    end = Date.parse(r.end);
  const day = 86400000;
  return {
    start: new Date(start - (end - start + day)).toISOString().slice(0, 10),
    end: new Date(start - day).toISOString().slice(0, 10),
  };
}
export function analyse(desk: Desk) {
  const titleKey = (p: PageData) =>
    (p.metaTitle || p.title).toLowerCase().trim().replace(/\s+/g, " ");
  const titles = new Map<string, number>(),
    traffic = new Map(desk.report?.rows.map((r) => [r.url, r])),
    prior = new Map(desk.previous?.rows.map((r) => [r.url, r]));
  const samples = new Map<string, Sample[]>();
  for (const p of desk.pages)
    if (p.active) titles.set(titleKey(p), (titles.get(titleKey(p)) ?? 0) + 1);
  for (const s of desk.samples) {
    if (!samples.has(s.gid)) samples.set(s.gid, []);
    samples.get(s.gid)!.push(s);
  }
  return desk.pages.map((p) => {
    const checks: string[] = [];
    if (!p.url)
      checks.push("核对发布状态及在线商店渠道，确认是否需要公开此页。");
    if (!p.textLength)
      checks.push("补充正文，说明适用场景、关键特性和常见问题。");
    if (!p.metaDescription)
      checks.push("检查主题生成的摘要，必要时补充独立的搜索描述。");
    if ((titles.get(titleKey(p)) ?? 0) > 1 && p.active)
      checks.push("标题与其他页面重复，加入能区分商品或主题的具体信息。");
    if (p.imageAlt === "")
      checks.push("检查主图用途，为传达信息的图片补写替代文字。");
    if ((p.metaTitle || p.title).length > 65)
      checks.push("标题超过 65 个字符，检查关键内容是否前置。");
    if (p.metaDescription.length > 160)
      checks.push("描述超过 160 个字符，检查摘要开头能否独立传达卖点。");
    const history = samples.get(p.gid) ?? [],
      current = history.filter((s) => s.url === p.url);
    return {
      ...p,
      checks,
      history,
      observed: current.length,
      cited: current.filter((s) => s.cited).length,
      baseline: p.active ? prior.get(p.url) : undefined,
      metrics: p.active ? traffic.get(p.url) : undefined,
    };
  });
}
export type Review = ReturnType<typeof analyse>[number];
export function checklist(p: Review, report: Report | null) {
  return [
    p.kind + " · " + p.availability,
    "标题　" + (p.metaTitle || p.title),
    "描述　" + (p.metaDescription || "未设置独立描述"),
    p.metrics && report
      ? "GSC " +
        scopeText(report.scope) +
        " " +
        report.start +
        " 至 " +
        report.end +
        " · " +
        p.metrics.clicks +
        " 次点击 / " +
        p.metrics.impressions +
        " 次展示"
      : "",
    p.observed
      ? "当前网址人工核验 · " + p.observed + " 次中有 " + p.cited + " 次被引用"
      : "",
    "\n待办",
    ...(p.checks.length ? p.checks : ["复核搜索意图与页面内容是否一致。"]).map(
      (c) => "□ " + c,
    ),
    "\n完成后记录修改日期，并对照同一网址的后续搜索表现。",
  ]
    .filter(Boolean)
    .join("\n");
}
