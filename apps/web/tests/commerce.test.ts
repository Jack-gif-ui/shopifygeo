import { test } from "node:test";
import assert from "node:assert/strict";
import {
  analyse,
  initial,
  mediumGroup,
  prepare,
  ratios,
  type Entry,
} from "../lib/commerce";
import { type Visit } from "../lib/traffic";
import { gaDays } from "../lib/server/traffic-google";
import { commerceFixture, endDate } from "./fixtures/commerce";

const origin = "https://shop.example",
  url = origin + "/blogs/tips/guide",
  dates = { end: "2026-12-14", days: 1 };
const base: Visit = {
  url,
  source: "google",
  medium: "organic",
  sessions: 80,
  engaged: 65,
  events: 8,
  purchases: 5,
  revenue: 100,
  purchaseRate: 0.05,
  carts: 12,
  checkouts: 9,
};
const ai = {
  ...base,
  source: "chatgpt.com",
  medium: "referral",
  url: url + "?utm_source=chat",
  sessions: 20,
  purchases: 3,
  purchaseRate: 0.1,
  revenue: 50,
};
const record = (visits: Visit[], day = dates.end): Entry => ({
  day,
  payload: { visits, currency: "USD", zone: "UTC" },
});
const before = record([{ ...base, revenue: 200 }], "2026-12-13");
test("landing page rates weight sessions, not purchases; compare only scoped traffic and respect variants", () => {
  const board = prepare(
    origin,
    dates,
    [],
    [before, record([base, ai, { ...base, url: url + "?variant=2" }])],
  );
  const r = analyse(board, { ...initial, signal: "decline" });
  assert.equal(r.rows.length, 1);
  assert.equal(r.rows[0].kind, "博客文章");
  assert.equal(r.now?.purchases, 8);
  assert.equal(r.now?.carts, 24);
  assert.equal(r.prior?.revenue, 200);
  assert.equal(ratios(r.now!).rate, 0.06);
  assert.equal(ratios(r.now!).perSession, 1.5);
  assert.equal(analyse(board, { ...initial, group: "AI" }).now?.sessions, 20);
  assert.equal(analyse(board, initial).rows.length, 2);
  assert.equal(mediumGroup("chatgpt.com", "cpc"), "其他来源");
  assert.equal(mediumGroup("google", "organic"), "Google 自然搜索");
  assert.equal(mediumGroup("google", "cpc"), "其他来源");
});
test("old reports, mixed currency, limited data, unknown URLs and missing days never create false zero or change", () => {
  const old = {
    ...base,
    purchaseRate: undefined,
    carts: undefined,
    checkouts: undefined,
  };
  const now = record([old, ai]);
  const diff = structuredClone(before);
  diff.payload.currency = "GBP";
  const r = analyse(prepare(origin, dates, [], [now, diff]), initial);
  assert.equal(r.now?.carts, null);
  assert.equal(r.prior?.revenue, null);
  assert.equal(r.now?.revenue, 150);
  assert.equal(ratios(r.now!).rate, null);
  assert.equal(r.prior?.sessions, 80);
  const mixed = analyse(
    prepare(origin, { ...dates, days: 2 }, [], [now, diff]),
    initial,
  );
  assert.equal(mixed.now?.revenue, null);
  for (const patch of [
    { limited: true },
    { zone: "Asia/Shanghai" },
    { zone: undefined },
  ]) {
    const board = prepare(
      origin,
      dates,
      [],
      [now, { ...before, payload: { ...before.payload, ...patch } }],
    );
    assert.equal(analyse(board, initial).prior, null);
  }
  assert.equal(
    analyse(prepare(origin, dates, [], [before]), initial).now,
    null,
  );
  const unknown = analyse(
    prepare(
      origin,
      dates,
      [],
      [
        record([
          { ...base, url: "https://other.example/x", sessions: 0, revenue: -2 },
        ]),
      ],
    ),
    initial,
  );
  assert.equal(unknown.rows[0].url, "");
  assert.equal(ratios(unknown.now!).perSession, null);
  assert.equal(unknown.now?.revenue, -2);
});
test("demo surfaces non-converting articles and zero purchase sessions", () => {
  const board = commerceFixture({ end: endDate, days: 14 }).board;
  const r = analyse(board, {
    ...initial,
    kind: "博客文章",
    signal: "checkout",
  });
  assert.equal(r.rows.length, 1);
  assert.equal(r.now?.purchases, 0);
  assert.equal(ratios(r.now!).rate, 0);
  assert.ok(r.rows[0].flags.includes("traffic"));
});
test("GA4 requests correct event metrics and degrades only on initial unsupported metric requests", async (t) => {
  let accepted = 7;
  const calls: number[] = [];
  t.mock.method(
    globalThis,
    "fetch",
    async (_target: string, init: RequestInit) => {
      const b = JSON.parse(String(init.body)),
        count = b.metrics.length;
      calls.push(count);
      if (count === 1) return Response.json({ rowCount: 0 });
      if (count === 8)
        assert.deepEqual(
          b.metrics.slice(5).map((m: { name: string }) => m.name),
          ["addToCarts", "checkouts", "sessionKeyEventRate:purchase"],
        );
      if (count > accepted) return new Response("", { status: 400 });
      const vals = (values: string[]) => values.map((value) => ({ value }));
      return Response.json({
        rowCount: 1,
        rows: [
          {
            dimensionValues: vals(["20261214", "/guide", "google", "organic"]),
            metricValues: vals(
              ["10", "8", "2", "2", "25", "3", "2", "0.1"].slice(0, count),
            ),
          },
        ],
      });
    },
  );
  const load = async () =>
    (await gaDays("test", "properties/91", origin, [dates.end])).get(dates.end)
      ?.visits?.[0];
  const partial = await load();
  assert.equal(partial?.carts, 3);
  assert.equal(partial?.purchaseRate, undefined);
  accepted = 5;
  assert.equal((await load())?.checkouts, undefined);
  accepted = 8;
  assert.equal((await load())?.purchaseRate, 0.1);
  assert.deepEqual(calls, [8, 7, 1, 8, 7, 5, 1, 8, 1]);
});
