import { analyse, type Filter, type Slice, type Point } from "../../lib/gsc";
import { shift } from "../../lib/traffic";
const products = [
  [
    "Cuban Link Chains",
    "/collections/cuban-link",
    "cuban link chain",
    158,
    2,
    6.5,
    8.2,
  ],
  [
    "Cuban Link Size Guide",
    "/blogs/style/cuban-link-sizes",
    "cuban link chain",
    79,
    3,
    9.8,
    6.4,
  ],
  [
    "Tennis Chain Styling Guide",
    "/blogs/style/how-to-wear-a-tennis-chain",
    "how to wear a tennis chain",
    123,
    1,
    12.1,
    4.8,
  ],
  [
    "Iced Out Pendants",
    "/collections/pendants",
    "iced out pendant",
    66,
    4,
    3.2,
    6.8,
  ],
  [
    "Moissanite Studs",
    "/products/moissanite-studs",
    "moissanite earrings for men",
    48,
    0,
    17,
    23.5,
  ],
  [
    "Gold Rope Chain",
    "/products/gold-rope-chain",
    "gold rope chain",
    31,
    2,
    21.5,
    22,
  ],
] as const;
export const fixtureEnd = "2026-12-15";
export async function reportFixture(filter: Filter) {
  const slices: Slice[] = [],
    titles = new Map<string, string>();
  for (let i = 0; i < 90; i++) {
    const day = shift(fixtureEnd, -i),
      pages: Point[] = [],
      terms: Point[] = [],
      ai: Point[] = [];
    products.forEach(([title, path, query, volume, base, now, prior], j) => {
      const url = "https://heyice.example" + path;
      titles.set(url, title);
      for (const [country, device, scale] of [
        ["USA", "MOBILE", 1],
        ["USA", "DESKTOP", 0.55],
        ["GBR", "MOBILE", 0.36],
        ["AUS", "DESKTOP", 0.22],
      ] as const) {
        const old = i >= 14,
          impressions = Math.round(scale * (volume + ((i * 7 + j * 3) % 13)));
        // Model weekday demand without changing the weekly totals.
        const weekday = [0, 1, -1, 0, -1, 0, 1][(i + (old ? 2 : 0)) % 7];
        const clicks =
            Math.round(scale * (old && j === 2 ? 7 : base)) +
            (base > 0 && country === "USA" && device === "MOBILE"
              ? weekday
              : 0),
          position = (old ? prior : now) + scale * 0.4;
        const page = { url, country, device, impressions, clicks };
        pages.push({ ...page, position });
        terms.push({
          ...page,
          query,
          position,
          impressions: Math.round(impressions * 0.75),
        });
        if (j < 4)
          ai.push({
            ...page,
            impressions: Math.ceil(impressions / 9),
            clicks: clicks >= 2 && i % 3 === 0 ? 1 : 0,
          });
      }
    });
    slices.push(
      { day, kind: "pages", payload: pages, limited: false },
      { day, kind: "terms", payload: terms, limited: false },
      { day, kind: "ai", payload: ai, limited: false },
    );
  }
  return analyse(slices, filter, titles);
}
