import { compare } from "../lib/competition";
import { valueBoard } from "../lib/value";
import { competitionFixture } from "./fixtures/insights";
import assert from "node:assert/strict";

const data = competitionFixture(28);
data.samples = Array.from({ length: 5000 }, (_, i) => ({
  ...data.samples[i % 28],
  links: [
    ...data.samples[i % 28].links,
    ...Array.from(
      { length: 7 },
      (_, j) => "https://extra" + j + ".example/pages/" + (i % 100),
    ),
  ],
}));
const items = Array.from({ length: 10000 }, (_, i) => ({
  gid: String(i),
  title: "Demo " + i,
  url: data.origin + "/blogs/style/p" + i,
  kind: "博客文章",
  links: [data.origin + "/products/chain"],
}));
const visits = items.map((v) => ({
  url: v.url,
  source: "google",
  medium: "organic",
  engaged: 1,
  sessions: 40,
  revenue: 100,
  events: 1,
  purchases: 1,
  purchaseRate: 0.025,
}));
const days = Array.from({ length: 28 }, (_, i) => ({
  kind: "ga4" as const,
  day: "2026-11-" + String(i + 1).padStart(2, "0"),
  updatedAt: "",
  payload: { visits, zone: "UTC", currency: "USD" },
}));
for (const [name, run] of [
  [
    "5000 answers",
    () => {
      const board = compare(data);
      assert.equal(board.valid + board.excluded, 5000);
    },
  ],
  [
    "10000 articles, 280000 visits",
    () => {
      const board = valueBoard(data.origin, items, days, 28, [], null);
      assert.equal(board.rows.length, 10000);
      assert.equal(board.rows[0].sessions, 1120);
    },
  ],
] as const) {
  const ms = Array.from({ length: 5 }, () => {
    const t = performance.now();
    run();
    return Math.round(performance.now() - t);
  });
  console.log(name, ms, "median ms", [...ms].sort((a, b) => a - b)[2]);
}
