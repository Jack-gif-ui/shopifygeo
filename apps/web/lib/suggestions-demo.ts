import { demoCommerce, endDemo } from "./commerce-demo";
import { demoReport } from "./gsc-demo";
import { buildSuggestions } from "./suggestions";
import { shift } from "./traffic";
import type { Run } from "./audit";

export async function demoInputs(days: number, end = endDemo) {
  const dates = { end, days },
    today = shift(endDemo, 3);
  const origin = "https://heyice.example";
  const commerce = demoCommerce(dates).board;
  const search = await demoReport({
    size: days,
    end,
    country: "",
    device: "",
  });
  const get = (path: string) => origin + path;
  const run: Run = {
    id: "demo",
    at: "2026-12-16T02:00:00Z",
    batch: 1,
    total: 2,
    robots: "",
    pages: [
      {
        url: get("/products/gold-rope-chain"),
        title: "Gold Rope Chain",
        kind: "商品",
        status: 404,
        robotBlocked: false,
        redirect: "",
        incoming: [],
        depth: null,
        failure: "",
        facts: null,
      },
      {
        url: get("/blogs/style/how-to-wear-a-tennis-chain"),
        title: "Tennis Chain Styling Guide",
        kind: "博客文章",
        status: 200,
        robotBlocked: false,
        redirect: "",
        incoming: [],
        depth: 1,
        failure: "",
        facts: {
          title: "Tennis Chain Styling Guide",
          description: "",
          h1: 1,
          noindex: false,
          nofollow: false,
          canonicals: [get("/blogs/style/how-to-wear-a-tennis-chain")],
          types: ["Article"],
          out: [],
          invalidJson: 0,
        },
      },
    ],
  };
  const samples = ["miss", "hit"].map((result, i) => ({
    watchId: "chain",
    target: get("/blogs/style/how-to-wear-a-tennis-chain"),
    question: "How do I style a tennis chain?",
    market: "us",
    channel: "ChatGPT",
    source: "api",
    result,
    at: shift(today, -i * 3) + "T12:00:00Z",
  }));
  return {
    origin,
    today,
    dates,
    search,
    commerce,
    samples,
    runs: [run],
  };
}
export async function example(days: number) {
  const report = buildSuggestions(await demoInputs(days));
  return {
    ...report,
    count: 0,
    items: report.items.map((item) => ({ ...item, key: item.url, task: null })),
  };
}
