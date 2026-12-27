import { test } from "node:test";
import assert from "node:assert/strict";
import { config } from "dotenv";
import { randomUUID } from "node:crypto";
import {
  check,
  weekEnd,
  weekly,
  defaults,
  validateRules,
} from "../lib/operations";
import { inputFixture } from "./fixtures/suggestions";
import { shift, recent, type Day } from "../lib/traffic";
import { compare, snapshot } from "../lib/follow-up";
import type { Term } from "../lib/research";
config({ path: ".env.local", quiet: true });
test("alerts deduplicate, retain unconfirmed problems and resolve only with evidence", async () => {
  const data = await inputFixture(7);
  const rows = check(data, defaults, []);
  assert.ok(rows.some((a) => a.rule === "audit"));
  assert.ok(rows.some((a) => a.rule === "conversion"));
  const day = shift(data.today, 1);
  const again = check({ ...data, today: day }, defaults, rows);
  assert.equal(again.length, rows.length);
  assert.equal(again[0].since, data.today);
  const pending = check({ ...data, today: day, runs: [] }, defaults, again);
  assert.equal(pending.find((a) => a.rule === "audit")?.pending, true);
  data.runs[0].pages[0].status = 200;
  const fixed = check({ ...data, today: day }, defaults, pending);
  assert.equal(fixed.find((a) => a.rule === "audit")?.resolved, day);
  assert.equal(
    check({ ...data, today: shift(day, 7) }, defaults, fixed).some(
      (a) => a.rule === "audit",
    ),
    false,
  );
  assert.equal(validateRules({ ...defaults, sessions: -1 }), null);
  assert.equal(validateRules({ ...defaults, rank: "true" }), null);
  assert.equal(
    check(data, { ...defaults, conversion: false }, again).some(
      (a) => a.rule === "conversion",
    ),
    false,
  );
});
test("drop thresholds, failed probes, incomplete rank samples and Google interruptions", async () => {
  const data = await inputFixture(7);
  const p = data.search.pages;
  p.previousSummary!.clicks = 100;
  p.summary!.clicks = 70;
  assert.ok(!check(data, defaults, []).some((a) => a.rule === "search"));
  p.summary!.clicks = 69;
  const s = data.samples[0];
  data.samples = ["miss", "miss", "timeout", "miss", "hit"].map(
    (result, i) => ({ ...s, result, at: shift(data.today, -i) }),
  );
  const term: Term = {
    id: "x",
    keyword: "test",
    market: "us",
    device: "desktop",
    history: [0, 1].map((i) => ({
      source: "manual",
      at: shift(data.today, -i),
      questions: [],
      related: [],
      rows: Array.from({ length: 10 }, (_, j) => ({
        rank: j + 1,
        url: i && j === 0 ? data.origin + "/" : "https://example.org/" + j,
        title: "",
        snippet: "",
      })),
    })),
  };
  const alerts = check(data, defaults, [], [term], {
    bound: true,
    scheduled: true,
    errors: ["auth"],
    last: shift(data.dates.end, -2),
  });
  for (const rule of ["rank", "sync", "ai", "search"])
    assert.ok(alerts.some((a) => a.rule === rule));
  assert.equal(alerts.filter((a) => a.rule === "sync").length, 2);
  const outage = check(data, defaults, [], [], {
    bound: true,
    errors: ["overall"],
  });
  const partial = check(data, defaults, outage, [], {
    bound: true,
    ok: ["ga4"],
  });
  assert.equal(partial.find((x) => x.rule === "sync")?.pending, true);
  assert.equal(
    check(data, defaults, partial, [], { bound: true, ok: ["overall"] }).find(
      (x) => x.rule === "sync",
    )?.resolved,
    data.today,
  );
  term.history[0].rows.pop();
  data.samples[1].channel = "Gemini";
  p.previousSummary = null;
  assert.ok(
    !check(data, defaults, [], [term]).some((a) =>
      ["rank", "ai", "search"].includes(a.rule),
    ),
  );
});
test("calendar weeks separate new cited URLs from repeats and unavailable samples", async () => {
  assert.equal(weekEnd("2027-01-01"), "2026-12-27");
  const d = await inputFixture(7, "2026-12-13");
  const s = d.samples[1];
  d.samples = [
    { ...s, at: "2026-12-12" },
    { ...s, at: "2026-12-11" },
    { ...s, at: "2026-12-04", result: "miss" },
  ];
  const w = weekly(d);
  assert.equal(w.start, "2026-12-07");
  assert.equal(w.newPages, 1);
  assert.equal(w.valid, 2);
  assert.equal(w.old, 1);
  assert.equal(weekly({ ...d, samples: [] }).newPages, null);
});
test("page comparisons respect sample identity, rank direction, currency, gaps and zero", () => {
  const url = "https://heyice.example/item",
    day = "2026-12-01";
  const period = (position: number, series: string, currency: string) =>
    snapshot(
      url,
      day,
      1,
      [
        {
          day,
          kind: "overall",
          updatedAt: day,
          payload: { pages: [{ url, clicks: 0, impressions: 20, position }] },
        },
        {
          day,
          kind: "ga4",
          updatedAt: day,
          payload: {
            zone: "UTC",
            currency,
            visits: [
              {
                url,
                source: "google",
                medium: "organic",
                events: 0,
                sessions: 30,
                engaged: 20,
                revenue: 0,
                purchases: 0,
              },
            ],
          },
        },
      ] as Day[],
      [{ day, series, result: "hit" }],
    );
  const a = period(12, "one", "USD"),
    b = period(6, "two", "EUR");
  const rows = compare(a, b);
  assert.equal(rows.find((r) => r.key === "rank")?.label, "改善");
  assert.equal(rows.find((r) => r.key === "clicks")?.label, "无明显变化");
  assert.equal(rows.find((r) => r.key === "citations")?.label, "数据不足");
  assert.equal(rows.find((r) => r.key === "revenue")?.label, "数据不足");
  assert.equal(snapshot(url, day, 7, [], []).values.clicks, null);
});
test("store check, saved weekly history, frozen task baseline and 7/14/28-day reviews are scoped", async () => {
  const { db } = await import("../lib/server/db");
  const { refreshOperations, operations } =
    await import("../lib/server/operations");
  const { baseline, reminders, inspectTask } =
    await import("../lib/server/follow-up");
  const { Prisma } = await import("../generated/prisma/client");
  const userId = randomUUID(),
    id = randomUUID(),
    owner = { id, userId },
    origin = "https://heyice.example",
    site = origin + "/",
    url = origin + "/guide",
    taskId = randomUUID();
  const now = new Date(),
    day = now.toISOString().slice(0, 10),
    completed = shift(day, -31);
  await db.user.create({
    data: { id: userId, name: "Ops", email: userId + "@example.test" },
  });
  try {
    await db.shop.create({
      data: {
        ...owner,
        name: "QA",
        domain: id + ".myshopify.com",
        storefront: origin,
        connectedAt: now,
        googleSite: site,
        googleBox: "fake-secret",
        trafficStatus: { errors: ["auth"] },
      },
    });
    await db.trafficDay.createMany({
      data: Array.from({ length: 63 }, (_, i) => ({
        shopId: id,
        kind: "overall",
        property: origin + "|" + site,
        day: shift(day, -i),
        payload: {
          pages: [
            { url, clicks: i >= 31 ? 1 : 5, impressions: 100, position: 10 },
          ],
        },
      })),
    });
    const a = await refreshOperations(owner, new Date(shift(day, -7)));
    const d = await refreshOperations(owner, now);
    assert.ok(a && d);
    assert.equal(d.weeks.length, 2);
    assert.equal(d.weeks[0].end, weekEnd(recent(now).end));
    assert.equal((await refreshOperations(owner, now))?.weeks.length, 2);
    assert.equal(d.incidents.filter((a) => a.rule === "sync").length, 1);
    assert.ok(!JSON.stringify(d).includes("fake-secret"));
    await assert.rejects(
      operations({ ...owner, userId: randomUUID() }, { action: "read" }),
    );
    await assert.rejects(
      operations(owner, {
        action: "configure",
        rules: { ...defaults, misses: 0 },
      }),
    );
    const saved = await baseline(
      db,
      owner,
      { state: "已完成", url },
      null,
      new Date(completed),
    );
    assert.notEqual(saved, Prisma.DbNull);
    await db.contentTask.create({
      data: {
        id: taskId,
        title: "test",
        body: "",
        url,
        shopId: id,
        state: "已完成",
        followUp: saved,
      },
    });
    await db.trafficDay.deleteMany({
      where: { shopId: id, day: { lt: completed } },
    });
    const list = await reminders(owner, new Date(shift(completed, 7)));
    assert.deepEqual(
      list[0].checks.map((c) => c.due),
      [true, false, false],
    );
    await assert.rejects(
      inspectTask(owner, taskId, 7, true, new Date(shift(completed, 7))),
    );
    for (const n of [7, 14, 28]) {
      const detail = await inspectTask(owner, taskId, n, true, now);
      assert.equal(detail.before.values.clicks, n);
      assert.equal(detail.after?.values.clicks, n * 5);
      assert.equal(detail.rows?.[0].label, "改善");
    }
    assert.ok((await reminders(owner, now))[0].checks.every((c) => c.done));
    await db.shop.update({
      where: owner,
      data: { googleSite: null, googleBox: null },
    });
    await assert.rejects(inspectTask(owner, taskId, 7, false, now));
  } finally {
    await db.user.delete({ where: { id: userId } });
    await db.$disconnect();
  }
});
