export type Target = { url: string; kind: string; title: string };
export type HTMLFacts = {
  title: string;
  description: string;
  h1: number;
  canonicals: string[];
  noindex: boolean;
  nofollow: boolean;
  types: string[];
  invalidJson: number;
  out: string[];
};
export type Inspection = {
  at: string;
  verdict: string;
  coverage: string;
  lastCrawl: string;
  googleCanonical: string;
  site: string;
};
export type Page = Target & {
  status: number | null;
  failure: string;
  redirect: string;
  robotBlocked: boolean | null;
  facts: HTMLFacts | null;
  incoming: string[];
  depth: number | null;
  inspection?: Inspection;
};
export type Snapshot = {
  pages: Page[];
  total: number;
  batch: number;
  robots: string;
};
export type Run = Snapshot & { id: string; at: string };
export type Board = {
  origin: string;
  connected: boolean;
  google: boolean;
  count: number;
  runs: Run[];
};
export const limit = 12;
export const groups = ["访问", "索引", "内链", "页面", "结构化数据"] as const;
export type Issue = {
  level: 1 | 2 | 3;
  group: (typeof groups)[number];
  name: string;
  proof: string;
  action: string;
};
export function graph(pages: Page[]) {
  const byUrl = new Map(pages.map((p) => [p.url, p]));
  for (const p of pages) {
    p.incoming = [];
    p.depth = null;
  }
  for (const p of pages)
    for (const to of p.facts?.out ?? []) {
      const dest = byUrl.get(to);
      if (dest && dest !== p) dest.incoming.push(p.url);
    }
  const home = pages.find((p) => p.kind === "首页");
  if (!home?.facts) return;
  home.depth = 0;
  const queue = [home];
  for (const p of queue)
    for (const link of p.facts?.out ?? []) {
      const dest = byUrl.get(link);
      if (dest && dest.depth === null) {
        dest.depth = p.depth! + 1;
        queue.push(dest);
      }
    }
}
const filler = new Set(
  "the for your and with you from how what where which to or an of in on a".split(
    " ",
  ),
);
function titleWords(title: string) {
  const tokens =
    title
      .normalize("NFKC")
      .toLowerCase()
      .match(/\p{Script=Han}+|[\p{L}\p{N}]+/gu) ?? [];
  return new Set(
    tokens.flatMap((word) => {
      if (word.length < 2 || filler.has(word)) return [];
      if (/^\p{Script=Han}/u.test(word)) {
        const chars = Array.from(word);
        return chars.slice(1).map((ch, i) => chars[i] + ch);
      }
      return [word];
    }),
  );
}
export function linkSuggestions(p: Page, pages: Page[]) {
  if (!p.facts || p.kind === "首页" || p.depth !== null) return [];
  const keywords = titleWords(p.title);
  return pages
    .flatMap((source) => {
      const { facts, depth, url, title } = source;
      if (
        !facts ||
        depth === null ||
        source.robotBlocked ||
        facts.noindex ||
        facts.nofollow ||
        facts.out.includes(p.url) ||
        url === p.url
      )
        return [];
      const words = titleWords(source.kind === "首页" ? facts.title : title);
      const shared = [...keywords].filter((word) => words.has(word));
      return shared.length ? [{ url, title, depth, shared }] : [];
    })
    .sort((a, b) => b.shared.length - a.shared.length || a.depth - b.depth)
    .slice(0, 3);
}
export function issues(p: Page, pages: Page[]) {
  const all: Issue[] = [];
  const add = (
    level: Issue["level"],
    group: Issue["group"],
    name: string,
    proof: string,
    action: string,
  ) => all.push({ level, group, name, proof, action });
  if (p.failure)
    add(
      2,
      "访问",
      "未能检查页面",
      p.failure,
      "检查店面密码、抓取规则及访问限制，再重新审计。",
    );
  else if (p.status && p.status >= 400)
    add(
      1,
      "访问",
      "HTTP 错误",
      "HTTP " + p.status,
      "检查发布状态与路径，恢复页面或把旧路径重定向到对应页面。",
    );
  else if (p.status && p.status >= 300)
    add(
      2,
      "访问",
      "页面重定向",
      "HTTP " + p.status + " · " + (p.redirect || "无有效目标"),
      "核对跳转目的地，将内部链接更新到最终网址。",
    );
  if (p.robotBlocked)
    add(
      1,
      "索引",
      "Googlebot 抓取受限",
      "robots.txt 禁止 Googlebot 抓取此路径",
      "确认是否需要公开该页，再检查 robots.txt 规则。",
    );
  const info = p.inspection;
  if (info && ["FAIL", "NEUTRAL"].includes(info.verdict))
    add(
      1,
      "索引",
      "Google 索引需核对",
      info.coverage || info.verdict,
      "打开 Search Console 核对排除原因和最近抓取时间。",
    );
  const f = p.facts;
  if (f) {
    if (f.noindex)
      add(
        1,
        "索引",
        "检测到 noindex",
        "HTML robots 或 X-Robots-Tag 含禁止索引指令",
        "若页面需要参与搜索，请核对主题和响应头中的索引指令。",
      );
    if (f.nofollow)
      add(
        2,
        "内链",
        "页面级 nofollow",
        "页面指示爬虫不跟踪链接",
        "核对主题或响应头中 nofollow 的适用范围。",
      );
    if (f.canonicals.length !== 1 || f.canonicals[0] !== p.url)
      add(
        2,
        "索引",
        !f.canonicals.length
          ? "缺少规范网址"
          : f.canonicals.length > 1
            ? "多个规范网址"
            : "规范网址不一致",
        f.canonicals.join(" · ") || "未找到 canonical",
        "确认首选 URL，检查主题中的 canonical 和语言版本。",
      );
    if (!f.title)
      add(
        2,
        "页面",
        "缺少标题",
        "未检测到有效 title",
        "补充能区分该页与同类商品的标题。",
      );
    if (!f.description)
      add(
        3,
        "页面",
        "缺少搜索描述",
        "未检测到 meta description",
        "补充与页面内容相符的独立摘要。",
      );
    if (f.h1 !== 1)
      add(
        3,
        "页面",
        "主标题需核对",
        f.h1 + " 个 H1",
        "核对主题结构，确保正文主标题清晰可辨。",
      );
    if (f.invalidJson)
      add(
        2,
        "结构化数据",
        "JSON-LD 解析失败",
        f.invalidJson + " 个脚本无法解析",
        "检查 JSON 语法与主题模板输出，修复后使用富媒体搜索结果测试。",
      );
    const expected =
      p.kind === "商品"
        ? ["Product", "ProductGroup"]
        : p.kind === "博客文章"
          ? ["Article", "BlogPosting", "NewsArticle"]
          : [];
    if (expected.length && !f.types.some((t) => expected.includes(t)))
      add(
        2,
        "结构化数据",
        "未见 " + expected[0] + " 类型",
        f.types.join(" · ") || "未发现 JSON-LD 类型",
        "检查主题是否输出与可见内容一致的结构化数据，并核对动态渲染或其他标记。",
      );
    const broken = pages.filter(
      (d) => [404, 410].includes(d.status ?? 0) && f.out.includes(d.url),
    );
    if (broken.length)
      add(
        1,
        "内链",
        "指向失效页面",
        broken.map((d) => d.url).join(" · "),
        "修复正文或导航中的失效链接，优先指向可访问的对应商品或文章。",
      );
    if (p.kind !== "首页" && pages.some((v) => v !== p && v.facts)) {
      if (!p.incoming.length)
        add(
          2,
          "内链",
          "样本内无入链",
          "本批其他已解析页面未链接到此页",
          "核对其他批次和完整站点地图，可从相关系列或选购指南增加上下文链接。",
        );
      else if (
        p.depth === null &&
        pages.some((x) => x.kind === "首页" && x.facts)
      )
        add(
          2,
          "内链",
          "样本内首页不可达",
          "有入链，但本批未发现从首页出发的路径",
          "检查导航或系列入口，确认是否经由未采样页面到达。",
        );
    }
  }
  return all.sort((a, b) => a.level - b.level);
}
export const results = (run: Run) =>
  run.pages
    .map((page) => ({ page, issues: issues(page, run.pages) }))
    .sort(
      (a, b) =>
        (a.issues[0]?.level ?? 4) - (b.issues[0]?.level ?? 4) ||
        b.issues.length - a.issues.length,
    );
export function indexLabel(p: Page) {
  const g = p.inspection;
  if (!g) return "未查询";
  return (
    (
      {
        PASS: "有效",
        FAIL: "异常",
        NEUTRAL: "已排除",
        PARTIAL: "部分有效",
      } as Record<string, string>
    )[g.verdict] ?? "待核实"
  );
}
export function changeCount(a: Run, b?: Run) {
  if (
    !b ||
    a.pages.length !== b.pages.length ||
    a.pages.some(
      (p) => !p.facts || !b.pages.some((t) => t.url === p.url && t.facts),
    )
  )
    return null;
  const keys = (run: Run) =>
    new Set(
      results(run).flatMap((r) =>
        r.issues
          .filter((i) => i.name !== "Google 索引需核对")
          .map((i) => JSON.stringify([r.page.url, i.name])),
      ),
    );
  const cur = keys(a),
    prev = keys(b);
  return {
    added: [...cur].filter((k) => !prev.has(k)).length,
    cleared: [...prev].filter((k) => !cur.has(k)).length,
  };
}
