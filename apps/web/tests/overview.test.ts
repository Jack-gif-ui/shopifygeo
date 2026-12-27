import { test } from "node:test";
import assert from "node:assert/strict";
import { inputFixture } from "./fixtures/suggestions";
import { summarizeStore } from "../lib/overview";
import { analyse, type Slice } from "../lib/gsc";
import { prepare } from "../lib/commerce";
import { shift } from "../lib/traffic";

test("store totals include prior-only pages and distinguish blanks, missing days and zero clicks", async () => {
  const input = await inputFixture(7);
  const { dates, origin } = input;
  const rows: Slice[] = Array.from({ length: 14 }, (_, i) => ({
    day: shift(dates.end, -i),
    kind: "pages",
    limited: false,
    payload: [
      {
        url: origin + (i < 7 ? "/new" : "/retired"),
        clicks: i < 7 ? 0 : 3,
        impressions: 25,
        device: "DESKTOP",
        country: "USA",
      },
    ],
  }));
  const filter = { size: 7, end: dates.end, device: "", country: "" };
  const report = async () =>
    summarizeStore({ ...input, search: await analyse(rows, filter) });
  const full = await report();
  assert.equal(full.current.clicks, 0);
  assert.equal(full.previous.clicks, 21);
  assert.equal(full.daily[0].previous.clicks, 3);
  rows[0].limited = true;
  assert.equal((await report()).previous.clicks, null);
  rows.shift();
  const partial = await report();
  assert.equal(partial.daily.at(-1)?.current.clicks, null);
  assert.equal(partial.daily[0].current.clicks, 0);
  assert.equal(partial.previous.clicks, null);
  assert.equal(partial.partialSearch, true);
});
test("inconsistent money is suppressed without hiding valid session totals or zero rates", async () => {
  const input = await inputFixture(7);
  const { dates, origin } = input;
  const records = Array.from({ length: 14 }, (_, i) => ({
    day: shift(dates.end, -i),
    payload: {
      currency: i < 7 ? "USD" : "EUR",
      zone: "UTC",
      visits: [
        {
          url: origin + "/page",
          sessions: 10,
          purchases: 0,
          engaged: 5,
          events: 0,
          source: "chatgpt.com",
          medium: "referral",
          purchaseRate: 0,
          revenue: 0,
        },
      ],
    },
  }));
  const run = () =>
    summarizeStore({ ...input, commerce: prepare(origin, dates, [], records) });
  const d = run();
  assert.equal(d.aiSessions, 70);
  assert.equal(d.previous.sessions, 70);
  assert.equal(d.current.rate, 0);
  assert.equal(d.current.revenue, 0);
  assert.equal(d.previous.revenue, null);
  assert.equal(d.daily[0].previous.revenue, null);
  records[0].payload.currency = "EUR";
  assert.equal(run().current.revenue, null);
  assert.equal(run().daily[0].current.revenue, null);
  records[0].payload.zone = "Asia/Tokyo";
  assert.equal(run().previous.sessions, null);
});
test("sample histories exclude failures and foreign hosts. Demo overview exposes only priority summaries", async () => {
  const input = await inputFixture(14);
  const [s] = input.samples;
  const d = summarizeStore({
    ...input,
    samples: [
      ...input.samples,
      { ...s, result: "timeout" },
      { ...s, result: "hit", at: shift(input.today, -14) },
      { ...s, target: "https://other.example/a" },
    ],
  });
  assert.deepEqual(d.samples.current, { valid: 2, hits: 1, excluded: 1 });
  assert.equal(d.samples.previous.hits, 1);
  assert.equal(d.pages.length, 4);
  assert.equal(d.pages[0].title, "Gold Rope Chain");
  assert.equal(JSON.stringify(d).includes("watchId"), false);
  const empty = summarizeStore({
    ...input,
    search: undefined,
    commerce: undefined,
    samples: [],
    runs: [],
  });
  assert.deepEqual(empty.current, {
    clicks: null,
    sessions: null,
    revenue: null,
    rate: null,
  });
  assert.equal(empty.total, 0);
  assert.equal(empty.samples.current.valid, 0);
});
