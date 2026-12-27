import { valueBoard, type Item, type Journey } from "../../lib/value";
import { shift, type Day } from "../../lib/traffic";
import type { Competition } from "../../lib/competition";
const origin = "https://heyice.example";
export const fixtureEnd = "2026-12-17";
const products = [
  "Cuban Chain 12mm",
  "Cuban Chain 8mm",
  "Diamond Cuban Chain",
].map((title, i) => ({
  title,
  kind: "商品",
  gid: "p" + i,
  url: origin + "/products/" + ["12mm", "8mm", "diamond"][i],
}));
const articles: Item[] = [
  "How to Choose the Right Cuban Link Chain",
  "How to Style a Diamond Chain",
  "Cuban Chain Sizing Guide",
  "How to Clean Iced Out Jewelry",
].map((title, i) => ({
  title,
  gid: "a" + i,
  kind: "博客文章",
  url:
    origin +
    "/blogs/style/" +
    ["choose-cuban", "style-diamond", "sizing", "clean"][i],
  links: [
    ...products.slice(i).map((p) => p.url),
    origin + "/collections/chains",
  ],
}));
export function valueFixture(days: number) {
  const records: Day[] = [];
  for (let i = 0; i < days; i++) {
    const day = shift(fixtureEnd, -i);
    records.push(
      {
        day,
        kind: "overall",
        updatedAt: day,
        payload: {
          pages: articles.map((a, j) => ({
            url: a.url,
            clicks: [45, 27, 3, 1][j],
            impressions: [1018, 650, 90, 84][j],
          })),
        },
      },
      {
        day,
        kind: "ga4",
        updatedAt: day,
        payload: {
          currency: "USD",
          zone: "America/New_York",
          visits: articles.map((a, j) => ({
            url: a.url,
            sessions: [52, 35, 3, 2][j],
            source: i % 7 ? "google" : "chatgpt.com",
            medium: i % 7 ? "organic" : "referral",
            purchases: 0,
            events: 0,
            engaged: 1,
            revenue: [61, 10, 9, 0][j],
            purchaseRate: [0.025, 0.004, 0.04, 0][j],
          })),
        },
      },
    );
  }
  const paths = products.map((p, i) => ({
    url: p.url,
    stats: {
      clicks: [156, 128, 102][i],
      sessions: [144, 120, 100][i],
      carts: [32, 21, 15][i],
      buyers: [7, 5, 3][i],
      direct: [700, 440, 310][i],
      assisted: [190, 120, 90][i],
      orders: [7, 5, 3][i],
    },
  }));
  const job: Journey = {
    currency: "USD",
    rows: 364,
    articles: [
      {
        url: articles[0].url,
        products: paths,
        total: {
          clicks: 386,
          sessions: 350,
          carts: 68,
          buyers: 15,
          direct: 1450,
          assisted: 400,
          orders: 15,
        },
      },
    ],
  };
  return {
    ...valueBoard(
      origin,
      [
        ...articles,
        ...products,
        {
          gid: "c",
          title: "Chains",
          kind: "系列",
          url: origin + "/collections/chains",
        },
      ],
      records,
      days,
      [
        {
          gid: "a0",
          budget: {
            currency: "USD",
            ai: 15,
            editor: 125,
            images: 40,
            other: 0,
            margin: 50,
          },
        },
      ],
      days === 28 ? job : null,
    ),
    version: "",
  };
}
export function competitionFixture(days: number): Competition {
  const domains = ["icehouse.example", "chainlab.example"];
  return {
    origin,
    domains,
    samples: Array.from({ length: days }, (_, i) => {
      const rival =
        "https://" + domains[i % 2] + "/guides/" + (i % 3 ? "fit" : "metal");
      const links = [
        rival,
        rival + "?utm_source=ai",
        "https://jewelry-journal.example/blog/chains",
      ];
      if (i % 3 === 1) links.push(articles[0].url);
      return {
        day: shift(fixtureEnd, -i),
        question:
          i % 2
            ? "Which Cuban chain width fits a smaller neck?"
            : "Is gold plating suitable for daily wear?",
        target: articles[i % 2].url,
        market: i % 3 ? "us" : "gb",
        channel: ["ChatGPT", "Gemini", "Google AI Mode", "Google AI Overviews"][
          i % 4
        ],
        source: i % 3 ? "api" : "manual",
        result: i % 8 === 7 ? "failed" : i % 3 === 1 ? "hit" : "miss",
        links,
      };
    }),
  };
}
