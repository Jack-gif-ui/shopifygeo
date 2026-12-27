import { prepare, type Dates, type Entry } from "../../lib/commerce";
import { shift, type Visit } from "../../lib/traffic";

export const endDate = "2026-12-15";
const origin = "https://heyice.example";
const items = [
  [
    "Cuban Link Size Guide",
    "/blogs/style/cuban-link-sizes",
    "博客文章",
    63,
    10,
    4,
    2,
    138,
  ],
  [
    "Tennis Chain Styling Guide",
    "/blogs/style/how-to-wear-a-tennis-chain",
    "博客文章",
    38,
    4,
    1,
    0,
    129,
  ],
  ["Cuban Link Chains", "/collections/cuban-link", "系列", 56, 13, 6, 3, 158],
  ["Moissanite Studs", "/products/moissanite-studs", "商品", 35, 5, 2, 1, 89],
  ["Gold Rope Chain", "/products/gold-rope-chain", "商品", 18, 1, 0, 0, 115],
  [
    "How to Clean Iced Out Jewelry",
    "/blogs/style/jewelry-care",
    "博客文章",
    24,
    2,
    1,
    1,
    95,
  ],
] as const;
export function commerceFixture(dates: Dates) {
  const days: Entry[] = [];
  for (let i = 0; i < 90; i++) {
    const visits: Visit[] = [];
    const old = i >= 14;
    items.forEach(([, path, , volume, carts, checkouts, sold, price], j) => {
      for (const [source, medium, weight] of [
        ["google", "organic", 1],
        ["chatgpt.com", "referral", 0.31],
        ["gemini.google.com", "referral", 0.14],
        ["(direct)", "(none)", 0.2],
        ["newsletter", "email", 0.18],
      ] as const) {
        const sessions = Math.round((volume + ((i * 13 + j) % 11)) * weight);
        const purchases =
          Math.round(
            (old && j === 2 ? 5 : old && j === 0 ? 1 : sold) * weight,
          ) + (sold > 0 && i % 5 === 0 ? 1 : 0);
        visits.push({
          url: origin + path,
          source,
          medium,
          sessions,
          engaged: Math.round(sessions * 0.65),
          events: purchases,
          carts: Math.max(purchases, Math.round(carts * weight)),
          checkouts: Math.max(purchases, Math.round(checkouts * weight)),
          purchases,
          revenue: purchases * price,
          purchaseRate: purchases / sessions,
        });
      }
    });
    days.push({
      day: shift(endDate, -i),
      payload: { visits, currency: "USD", zone: "America/Los_Angeles" },
    });
  }
  return {
    origin,
    property: "Catalog QA",
    label: "QA",
    ready: false,
    board: prepare(
      origin,
      dates,
      items.map(([title, path, kind]) => ({ url: origin + path, title, kind })),
      days,
    ),
  };
}
