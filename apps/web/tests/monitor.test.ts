import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { config } from "dotenv";
import {
  type Monitor,
  channels,
  compare,
  evidence,
  overview,
  canonical,
} from "../lib/monitor";
import { parseGoogle, parseChat } from "../lib/server/probe";
config({ path: ".env.local", quiet: true });
const target = { target: "https://example.test/pages/dress", byDomain: false };
const google = {
  search_metadata: { status: "Success" },
  text_blocks: [{ snippet: "A", list: [{ reference_indexes: [1] }] }],
  references: [
    { index: 0, link: target.target },
    { index: 1, link: "https://other.test/" },
  ],
};
const chat = {
  status_code: 20000,
  tasks: [
    {
      status_code: 20000,
      result: [
        {
          markdown: "Answer",
          sources: [{ url: target.target + "?utm_source=chatgpt.com#dress" }],
          search_results: [{ url: "https://other.test/" }],
        },
      ],
    },
  ],
};
test("only linked citations count, not search results, ambiguous sources or deceptive domains", () => {
  assert.equal(parseChat(target, chat).result, "hit");
  assert.equal(
    parseChat({ ...target, target: "https://other.test/" }, chat).result,
    "miss",
  );
  assert.equal(parseGoogle(target, "Gemini", google).result, "miss");
  assert.equal(
    parseGoogle(target, "Google AI Mode", { ...google, references: [] }).result,
    "unknown",
  );
  assert.equal(
    parseGoogle(target, "Google AI Overviews", google).result,
    "absent",
  );
  assert.equal(
    parseGoogle(target, "Google AI Overviews", { ...google, error: "blocked" })
      .result,
    "failed",
  );
  assert.equal(
    evidence({ ...target, byDomain: true }, "a", [
      "https://example.test.evil.test/",
    ]).result,
    "miss",
  );
  assert.equal(
    evidence(target, "a", [target.target + "?variant=42"]).result,
    "miss",
  );
  assert.equal(
    evidence(target, "a", ["javascript:alert(1)"]).result,
    "unknown",
  );
  assert.equal(canonical(target.target + "#x"), target.target);
});
test("changes compare the same question, source and platform with previous valid observations", () => {
  const samples = ["hit", "absent", "miss", "hit", "hit"].map((result, i) => ({
    id: String(i),
    channel: "Gemini",
    source: i === 3 ? "manual" : "api",
    result,
    links: [],
    answer: "",
    capturedAt: "2026-11-0" + (6 - i),
  }));
  const watch: Monitor = {
    ...target,
    samples,
    id: "q",
    question: "A",
    market: "us",
    channels,
    nextRun: null,
    running: false,
  };
  assert.equal(compare(watch, samples[0]), "新增引用");
  assert.equal(compare(watch, samples[2]), "失去引用");
  assert.equal(compare(watch, samples[3]), "首次有效采样");
  assert.deepEqual(
    overview([watch], "api").find((r) => r.channel === "Gemini"),
    { channel: "Gemini", total: 4, hits: 2, valid: 3 },
  );
});
test("paid runs are opt-in, bounded, serialised and scheduled once with isolated provider failures", async (t) => {
  const { db } = await import("../lib/server/db");
  const { runWatch, board } = await import("../lib/server/monitor");
  const uid = randomUUID(),
    domain = uid + ".myshopify.com",
    connectedAt = new Date();
  process.env.AI_MONITOR_SHOPS = domain;
  process.env.AI_DAILY_LIMIT = "0";
  process.env.SERPAPI_KEY = "test-serp";
  process.env.DATAFORSEO_LOGIN = "qa";
  process.env.DATAFORSEO_PASSWORD = "qa";
  const calls: string[] = [];
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    const u = new URL(url);
    assert.equal(init.redirect, "error");
    if (u.host === "api.dataforseo.com") {
      calls.push("chat");
      assert.equal(
        JSON.parse(String(init.body))[0].location_name,
        "United States",
      );
      return Response.json(chat);
    }
    assert.equal(u.host, "serpapi.com");
    const k = u.searchParams.get("engine")!;
    calls.push(k);
    if (k === "google")
      return Response.json({ ...google, ai_overview: { page_token: "abc" } });
    if (k === "google_ai_overview")
      return Response.json({
        ...google,
        ai_overview: {
          ...google,
          text_blocks: [{ snippet: "A", reference_indexes: [0] }],
        },
      });
    if (k === "google_ai_mode")
      return Response.json({ error: "not logged" }, { status: 429 });
    return Response.json(google);
  });
  await db.user.create({
    data: { id: uid, email: uid + "@example.test", name: "test" },
  });
  try {
    const { id } = await db.shop.create({
      data: {
        domain,
        userId: uid,
        storefront: "https://example.test",
        name: "test",
        connectedAt,
        shopifyId: randomUUID(),
      },
    });
    const w = await db.watch.create({
      data: {
        ...target,
        shopId: id,
        channels,
        question: "Test question",
        market: "us",
        nextRun: new Date(0),
        scheduledFor: connectedAt,
      },
    });
    await assert.rejects(runWatch(id, uid, w.id), /disabled/);
    await assert.rejects(runWatch(id, "other", w.id));
    assert.equal(calls.length, 0);
    process.env.AI_DAILY_LIMIT = "4";
    await Promise.allSettled([
      runWatch(id, uid, w.id, true),
      runWatch(id, uid, w.id, true),
    ]);
    const data = await board(id, uid);
    assert.equal(data.remaining, 0);
    assert.equal(calls.length, 5);
    assert.equal(data.watches[0].running, false);
    assert.ok(Date.parse(data.watches[0].nextRun!) > Date.now());
    assert.deepEqual(data.watches[0].samples.map((s) => s.result).sort(), [
      "hit",
      "hit",
      "miss",
      "quota",
    ]);
    assert.ok(!JSON.stringify(data).includes("test-serp"));
    await assert.rejects(runWatch(id, uid, w.id), /limit/);
    await db.watch.update({
      where: { id: w.id },
      data: { nextRun: new Date(0) },
    });
    await db.shop.update({ where: { id }, data: { connectedAt: null } });
    await runWatch(id, uid, w.id, true);
    assert.equal(
      (await db.watch.findUniqueOrThrow({ where: { id: w.id } })).nextRun,
      null,
    );
    assert.equal(calls.length, 5);
  } finally {
    await db.user.delete({ where: { id: uid } });
    await db.$disconnect();
  }
});
