export const platforms = [
  "ChatGPT",
  "AI Overviews",
  "Gemini",
  "AI Mode",
] as const;
export const colors = [
  "var(--chart-1)",
  "var(--chart-2)",
  "var(--chart-3)",
  "var(--input)",
];
export const pages = [
  [
    "The Ultimate Guide to Summer Wedding Guest Dresses",
    "/blogs/style/summer-wedding-guest-dresses",
    "What should I wear to a summer wedding in Australia?",
  ],
  [
    "Linen Dresses",
    "/collections/linen-dresses",
    "Which brands have breathable linen dresses for summer?",
  ],
  [
    "How to Style a Maxi Dress for Any Occasion",
    "/blogs/style/how-to-style-a-maxi-dress",
    "How do you style a maxi dress for a weekend brunch?",
  ],
  [
    "Sienna Silk Midi Dress",
    "/products/sienna-silk-midi-dress",
    "What silk midi dress works for a garden wedding?",
  ],
  [
    "Wedding Guest Dresses",
    "/collections/wedding-guest",
    "Where can I find formal wedding guest dresses?",
  ],
  [
    "A Guide to Choosing the Perfect Dress Length",
    "/blogs/style/dress-length-guide",
    "How do I choose between midi and maxi dresses?",
  ],
  [
    "Olivia Linen Wrap Dress",
    "/products/olivia-linen-wrap-dress",
    "Which linen wrap dresses are adjustable?",
  ],
  [
    "What to Wear to a Beach Wedding",
    "/blogs/style/beach-wedding",
    "Which dresses are good for a beach ceremony?",
  ],
  [
    "New Arrivals",
    "/collections/new-arrivals",
    "Where can I shop for new resort wear?",
  ],
  [
    "The Best Fabrics for a Summer Dress",
    "/blogs/style/best-summer-fabrics",
    "What fabrics are best for hot weather?",
  ],
  [
    "Isla Floral Maxi Dress",
    "/products/isla-floral-maxi",
    "Who sells floral maxi dresses?",
  ],
  [
    "How to Care for Silk",
    "/blogs/style/care-for-silk",
    "How do I wash a silk dress?",
  ],
].map(([title, path, question]) => ({
  title,
  path,
  question,
  url: "https://deardeer.com" + path,
}));
export type Page = (typeof pages)[number];
export type Stats = {
  clicks: number;
  impressions: number;
  aiImpressions: number;
  aiClicks: number;
  revenue: number;
  cites: number;
};
export type Row = Page & Stats & { sources: number[] };
export const fmt = (x: number) =>
  x.toLocaleString("en-US", { maximumFractionDigits: 0 });
export const money = (x: number) => "$" + fmt(x);
export const ratio = (a: number, b: number) =>
  b ? ((a * 100) / b).toFixed(2) + "%" : "—";
export const dates = [7, 28, 90];
const base = Date.UTC(2026, 11, 17);
const value = (i: number) => Math.abs(Math.sin(i * 71.7 + 3.63) * 4213) % 1;
const signal = [
  0.57, 0.63, 0.6, 0.78, 0.68, 0.65, 0.74, 0.83, 0.8, 0.68, 0.72, 0.84, 0.87,
  0.82, 0.73, 0.75, 0.88, 0.82, 0.93, 0.9, 0.79, 0.85, 0.91, 1, 0.89, 0.95,
  1.03, 1.09,
];
const zero = (): Stats => ({
  clicks: 0,
  impressions: 0,
  aiImpressions: 0,
  aiClicks: 0,
  revenue: 0,
  cites: 0,
});
function sum(rows: Stats[]) {
  let total = zero();
  for (const row of rows)
    for (const k of Object.keys(total) as (keyof Stats)[]) total[k] += row[k];
  return total;
}
// A fixed two-period fixture. Counts are derived once from URL/day/platform observations.
function makeDay(i: number) {
  const date = new Date(base + (i - 179) * 86400000).toISOString().slice(0, 10);
  const rate =
    i >= 152 ? signal[i - 152] : (0.47 + 0.3 * value(i)) * (0.68 + i / 480);
  const rows = pages.map((page, p) => {
    const seed = i * 171 + p * 37;
    const weight = [
      0.225, 0.168, 0.132, 0.104, 0.088, 0.07, 0.055, 0.049, 0.041, 0.033,
      0.021, 0.014,
    ][p];
    const clicks = Math.round(
      2100 * weight * rate * (0.78 + 0.44 * value(seed)),
    );
    const impressions = Math.round(clicks * (15 + 14 * value(seed + 1)));
    const aiClicks = Math.round(
      clicks * (0.12 + 0.3 * value(i + 33)) * (0.62 + 0.72 * value(seed + 2)),
    );
    const aiImpressions = Math.min(
      impressions,
      Math.round(aiClicks * (14 + 12 * value(seed + 3))),
    );
    const revenue = Math.round(
      (p === 0 ? 0.13 : p % 3 === 1 ? 0.58 : 0.38) *
        clicks *
        value(seed + 4) *
        2,
    );
    const sources = [0.41, 0.29, 0.19, 0.11].map((share, s) =>
      Math.floor(55 * share * weight * rate + value(seed + 5 + s)),
    );
    const cites = sources.reduce((a, b) => a + b, 0);
    return {
      ...page,
      clicks,
      impressions,
      aiClicks,
      aiImpressions,
      cites,
      revenue,
      sources,
    };
  });
  return { date, rows, ...sum(rows) };
}
const history = Array.from({ length: 180 }, (_, i) => makeDay(i));
export function report(days: number, offset = 0) {
  const period = history.slice(
    history.length - offset - days,
    history.length - offset,
  );
  const rows = pages.map((page, p) => {
    const parts = period.map((d) => d.rows[p]);
    return {
      ...page,
      ...sum(parts),
      sources: platforms.map((_, s) =>
        parts.reduce((n, r) => n + r.sources[s], 0),
      ),
    };
  });
  return {
    period,
    rows,
    total: sum(rows),
    sources: platforms.map((_, s) =>
      rows.reduce((n, r) => n + r.sources[s], 0),
    ),
  };
}
export type Report = ReturnType<typeof report>;
export function change(current: number, prev: number) {
  return prev ? (current / prev - 1) * 100 : null;
}
export function kind(path: string) {
  return path.startsWith("/blogs/")
    ? "博客文章"
    : path.startsWith("/products/")
      ? "商品"
      : "商品系列";
}
