import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { config } from "dotenv";
import { example } from "./fixtures/suggestions";
import { buildSuggestions, type Inputs, brief } from "../lib/suggestions";
import { reportFixture } from "./fixtures/gsc";
import { commerceFixture } from "./fixtures/commerce";
import type { Run } from "../lib/audit";
import { recent, shift } from "../lib/traffic";
config({ path: ".env.local", quiet: true });
const origin = "https://heyice.example",
  url = origin + "/products/test";
const dates = { end: "2026-12-15", days: 14 };
const input: Inputs = {
  origin,
  today: "2026-12-18",
  dates,
  runs: [],
  samples: [],
};
const sample = {
  watchId: "a",
  target: url,
  question: "question",
  market: "us",
  channel: "ChatGPT",
  source: "manual",
  at: "2026-12-16",
  result: "miss",
};
function run(day: string, status: number): Run {
  return {
    id: day,
    at: day,
    total: 1,
    batch: 1,
    robots: "",
    pages: [
      {
        url,
        title: "测试",
        kind: "商品",
        incoming: [],
        status,
        failure: "",
        redirect: "",
        robotBlocked: false,
        facts: null,
        depth: null,
      },
    ],
  };
}
test("HeyIce merges all four sources for one page, orders critical faults and gives reproducible reasons", async () => {
  const board = await example(14);
  assert.equal(board.items[0].reasons[0].name, "HTTP 错误");
  const tennis = board.items.find((i) => i.url.endsWith("tennis-chain"))!;
  assert.equal(new Set(tennis.reasons.map((r) => r.source)).size, 4);
  assert.equal(tennis.priority, 1);
  assert.match(brief(tennis, dates), /结账/);
  assert.match(brief(tennis, dates), /ChatGPT/);
  assert.equal(board.items.length, new Set(board.items.map((i) => i.url)).size);
  assert.deepEqual(await example(14), board);
});
test("monitor never mixes channels, sources, markets or watch IDs and skips failed probes", () => {
  const previous = { ...sample, at: "2026-12-15", result: "hit" };
  const current = { ...sample, target: url + "?utm_medium=x" };
  const clear = buildSuggestions({
    ...input,
    samples: [
      sample,
      previous,
      { ...sample, at: "2026-12-17", result: "failed" },
    ],
  });
  assert.equal(clear.total, 1);
  assert.equal(clear.items[0].priority, 2);
  for (const other of [
    { channel: "Gemini" },
    { source: "api" },
    { watchId: "b" },
    { target: url + "?variant=2" },
    { market: "ca" },
    { at: "2026-12-03" },
    { result: "failed" },
  ]) {
    assert.equal(
      buildSuggestions({
        ...input,
        samples: [sample, { ...previous, ...other }],
      }).total,
      0,
    );
  }
  const repeated = [
    current,
    { ...current, at: "2026-12-15" },
    { ...current, at: "2026-12-14" },
  ];
  const answer = buildSuggestions({ ...input, samples: repeated });
  assert.equal(answer.items[0].priority, 3);
  assert.equal(answer.items[0].url, url);
  assert.equal(
    buildSuggestions({
      ...input,
      samples: repeated.map((r) => ({
        ...r,
        target: "https://foreign.example/p",
      })),
    }).total,
    0,
  );
});
test("latest per-page audit clears resolved faults, stale snapshots and incomplete inputs are not promoted", async () => {
  const search = await reportFixture({
    end: dates.end,
    size: 14,
    country: "",
    device: "",
  });
  const commerce = commerceFixture(dates).board;
  search.pages.current = 1;
  search.terms.limited = 1;
  commerce.coverage.limited = 1;
  const report = buildSuggestions({
    ...input,
    commerce,
    search,
    runs: [run("2026-12-10", 404), run("2026-12-12", 200)],
  });
  assert.equal(report.total, 0);
  assert.equal(report.notes.length, 3);
  assert.equal(
    buildSuggestions({ ...input, runs: [run("2026-10-01", 404)] }).total,
    0,
  );
});
test("scoped recommendations, matching GSC fallback, stale selections and concurrent saves preserve edits", async () => {
  const { db } = await import("../lib/server/db");
  const { suggestions } = await import("../lib/server/suggestions");
  const id = randomUUID(),
    userId = randomUUID(),
    where = { id, userId },
    site = origin + "/",
    read = { action: "read", days: 7 };
  await db.user.create({
    data: { id: userId, email: userId + "@example.test", name: "QA" },
  });
  try {
    await db.shop.create({
      data: {
        ...where,
        domain: id + ".myshopify.com",
        name: "QA",
        storefront: origin,
        connectedAt: new Date(),
        googleBox: "secret-simulation",
        googleSite: site,
      },
    });
    // Shopify can return active items without a published storefront URL.
    await db.catalogPage.create({
      data: {
        shopId: id,
        gid: "gid://shopify/Article/draft",
        kind: "博客文章",
        title: "未发布文章",
        url: "",
        availability: "未发布",
        aliases: [],
        metaTitle: "",
        metaDescription: "",
        textLength: 0,
        excerpt: "",
        sourceUpdatedAt: "2026-01-01",
      },
    });
    const end = recent().end;
    await db.trafficDay.createMany({
      data: Array.from({ length: 7 }, (_, i) => ({
        shopId: id,
        day: shift(end, -i),
        kind: "overall",
        property: origin + "|" + site,
        payload: {
          pages: [
            { url, impressions: 100, clicks: 1 },
            { url: url + "?variant=9", impressions: 90, clicks: 0 },
          ],
        },
      })),
    });
    await assert.rejects(suggestions({ ...where, userId: randomUUID() }, read));
    const report = await suggestions(where, read);
    assert.equal(report?.total, 2);
    assert.match(report!.coverage.gsc, /日报/);
    assert.ok(!JSON.stringify(report).includes("secret-simulation"));
    const plan = {
      action: "plan",
      confirm: true,
      days: 7,
      selected: report!.items.map((r) => r.key),
    };
    await assert.rejects(suggestions(where, { ...plan, confirm: false }));
    await assert.rejects(
      suggestions(where, {
        ...plan,
        selected: [plan.selected[0], "a".repeat(64)],
      }),
    );
    assert.equal(await db.contentTask.count({ where: { shopId: id } }), 0);
    const results = await Promise.all([
      suggestions(where, plan),
      suggestions(where, plan),
    ]);
    assert.equal(results[0]!.count + results[1]!.count, 2);
    await db.contentTask.updateMany({
      where: { shopId: id },
      data: { state: "已完成", title: "我的标题" },
    });
    const again = await suggestions(where, plan);
    assert.equal(again?.count, 0);
    assert.equal(again?.items[0].task?.title, "我的标题");
    assert.equal(again?.items[0].task?.state, "已完成");
    await db.shop.update({
      where,
      data: { googleSite: "sc-domain:heyice.example" },
    });
    assert.equal((await suggestions(where, read))?.total, 0);
    await assert.rejects(suggestions(where, plan));
    await db.shop.update({ where, data: { connectedAt: null } });
    assert.equal(await suggestions(where, read), null);
  } finally {
    await db.user.delete({ where: { id: userId } });
    await db.$disconnect();
  }
});
