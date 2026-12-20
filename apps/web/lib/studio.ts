export type Product = {
  gid: string;
  title: string;
  url: string;
  excerpt: string;
};
export type Profile = {
  name: string;
  audience: string;
  voice: string;
  rules: string;
};
export type Copy = {
  title: string;
  keyword: string;
  outline: string;
  body: string;
  seo: string;
  description: string;
  products: string[];
};
export type Idea = {
  title: string;
  keyword: string;
  reason: string;
  intent: string;
  target?: string;
  example?: Copy;
};
export type Story = {
  id: string;
  revision: number;
  status: string;
  content: Copy;
  updatedAt: string;
  remoteId?: string | null;
  blogId?: string | null;
};
export type Usage = {
  model: string;
  input: number;
  output: number;
  cost: number | null;
};
export type StudioData = {
  profile: Profile;
  ideas: Idea[];
  stories: Story[];
  products: Product[];
  models: string[];
  usage: Usage[];
  write: boolean;
  domain: string;
  unlinked: number;
};
export const stages: Record<string, string> = {
  draft: "编辑中",
  review: "待审核",
  approved: "已审核",
  sending: "发送中",
  uncertain: "需核对 Shopify",
  sent: "已建 Shopify 草稿",
  simulated: "已模拟交付",
};
export const emptyCopy = (): Copy => ({
  title: "",
  keyword: "",
  outline: "",
  body: "",
  seo: "",
  description: "",
  products: [],
});
export function readProfile(value: unknown): Profile {
  const p = value as Profile;
  if (
    !p ||
    ![p.name, p.audience, p.voice, p.rules].every(
      (v) => typeof v === "string" && v.length <= 2000,
    ) ||
    !p.name.trim() ||
    p.name.length > 80
  )
    throw Error("profile");
  return {
    name: p.name.trim(),
    audience: p.audience,
    voice: p.voice,
    rules: p.rules,
  };
}
export function readCopy(value: unknown): Copy {
  const p = value as Copy;
  if (
    !p ||
    ![p.title, p.keyword, p.outline, p.body, p.seo, p.description].every(
      (v) => typeof v === "string",
    ) ||
    p.title.length > 200 ||
    !p.title.trim() ||
    p.keyword.length > 180 ||
    p.outline.length > 3000 ||
    p.body.length > 45000 ||
    p.seo.length > 120 ||
    p.description.length > 320 ||
    !Array.isArray(p.products) ||
    p.products.length > 6 ||
    p.products.some((x) => typeof x !== "string" || x.length > 220)
  )
    throw Error("copy");
  return {
    title: p.title.trim(),
    keyword: p.keyword.trim(),
    body: p.body,
    outline: p.outline,
    seo: p.seo,
    description: p.description,
    products: [...new Set(p.products)],
  };
}
const words = (s: string) =>
  new Set(
    s
      .toLowerCase()
      .match(/[a-z0-9]+|[\u4e00-\u9fff]/g)
      ?.filter(
        (t) =>
          ![
            "what",
            "your",
            "how",
            "the",
            "for",
            "and",
            "with",
            "you",
            "are",
            "can",
          ].includes(t),
      ) ?? [],
  );
export function recommend(s: string, products: Product[]) {
  const query = words(s);
  return products
    .map((p) => ({
      p,
      score: [...words(p.title)].filter((w) => query.has(w)).length,
    }))
    .sort((a, b) => b.score - a.score);
}
export function brief(idea: Idea, products: Product[]): Copy {
  const matches = recommend(idea.title + " " + idea.keyword, products)
    .filter((m) => m.score > 0)
    .slice(0, 3);
  return {
    ...emptyCopy(),
    title: idea.title.slice(0, 200),
    keyword: idea.keyword.slice(0, 180),
    outline:
      "Answer the buyer’s question directly\nCompare options and trade-offs\nCheck fit and product details\nFrequently asked questions",
    products: matches.map((m) => m.p.gid),
  };
}
export function manualDraft(p: Copy) {
  return {
    ...p,
    seo: p.seo || p.title.slice(0, 60),
    body: p.outline
      .split("\n")
      .filter(Boolean)
      .map((s) => "## " + s + "\n\n[Complete this section]")
      .join("\n\n"),
  };
}
function similarity(a: string, b: string) {
  const x = words(a),
    y = words(b);
  return (
    [...x].filter((w) => y.has(w)).length /
    Math.max(1, new Set([...x, ...y]).size)
  );
}
export function inspect(p: Copy, goods: Product[], others: Copy[]) {
  const selected = p.products
    .map((id) => goods.find((g) => g.gid === id))
    .filter((g): g is Product => !!g);
  const source = selected
    .map((g) => g.title + " " + g.excerpt)
    .join(" ")
    .toLowerCase();
  const text = [p.title, p.seo, p.description, p.body].join(" ");
  const claimsIn = (text: string) =>
    Array.from(
      new Set(
        text
          .toLowerCase()
          .match(
            /\b(?:\d+(?:\.\d+)?\s*(?:mm|cm|karat|k|inches|inch)|solid gold|sterling silver|waterproof|hypoallergenic|moissanite|natural diamonds?|lab[- ]grown diamonds?|lifetime warranty|free shipping|in stock)\b|[$£€]\s*\d+(?:\.\d+)?/g,
          ) ?? [],
      ),
    );
  const claims = claimsIn(text);
  const normalize = (c: string) =>
    c.replace(/\s+/g, "").replace(/inches$/, "inch");
  const verified = new Set(claimsIn(source).map(normalize));
  const unverified = claims.filter(
    (c) =>
      !verified.has(normalize(c)) || /[$£€]|warranty|shipping|stock/.test(c),
  );
  const duplicate = others.find(
    (o) =>
      o.title.trim().toLowerCase() === p.title.trim().toLowerCase() ||
      (o.body.length > 250 && similarity(o.body, p.body) > 0.82),
  );
  const errors = [
    !p.title.trim() && "补充文章标题",
    (!p.keyword.trim() || !p.description.trim() || !p.seo.trim()) &&
      "补齐关键词与搜索标题、描述",
    (p.body.trim().length < 250 ||
      p.body.includes("[Complete this section]")) &&
      "完成正文，至少 250 个字符",
    /https?:\/\/|www\.|<\s*\/?[a-z]|\]\s*\(/i.test(text) &&
      "移除手写链接与 HTML，使用下方商品关联",
    !p.products.length && "至少关联一件商品",
    selected.length !== p.products.length &&
      "选中的商品已失效，请移除并重新关联",
    unverified.length > 0 &&
      "商品资料未支持或需实时确认，请移除或核实后改写 · " +
        unverified.join("、"),
    duplicate && "与已有文章重复或高度相似 · " + duplicate.title,
  ].filter((s): s is string => typeof s === "string");
  const tips = [
    p.seo.length > 60 && "搜索标题超过 60 个字符",
    (p.description.length < 90 || p.description.length > 160) &&
      "建议英文描述在 90–160 个字符之间",
    !/^## /m.test(p.body) && "可用二级标题分隔段落",
    !/\?/g.test(p.body) && "建议加入读者常问的问题与简短回答",
    p.keyword &&
      !text.toLowerCase().includes(p.keyword.toLowerCase()) &&
      "检查目标词与文章主题是否一致",
  ].filter((s): s is string => typeof s === "string");
  return { errors, tips, selected, claims };
}
const escape = (s: string) =>
  s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
export function renderBody(p: Copy, products: Product[]) {
  const lines = p.body.split(/\r?\n/);
  const html: string[] = [];
  let list = false;
  for (const line of lines.concat("")) {
    const s = line.trim(),
      item = s.startsWith("- ");
    if (list && !item) html.push("</ul>");
    if (!list && item) html.push("<ul>");
    list = item;
    if (!s) continue;
    const tag = item
      ? "li"
      : s.startsWith("## ")
        ? "h2"
        : s.startsWith("### ")
          ? "h3"
          : "p";
    html.push(
      "<" +
        tag +
        ">" +
        escape(s.replace(/^(## |### |- )/, "")).replace(
          /\*\*([^*]+)\*\*/g,
          "<strong>$1</strong>",
        ) +
        "</" +
        tag +
        ">",
    );
  }
  const links = p.products
    .map((id) => products.find((g) => g.gid === id))
    .filter((g) => g && /^https:\/\//.test(g.url))
    .map(
      (g) =>
        '<li><a href="' +
        escape(g!.url) +
        '">' +
        escape(g!.title) +
        "</a></li>",
    );
  if (links.length)
    html.push("<h2>Explore the pieces</h2><ul>" + links.join("") + "</ul>");
  return html.join("\n");
}
