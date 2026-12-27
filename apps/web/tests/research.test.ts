import { config } from "dotenv";
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import {
  breakdown,
  manual,
  hostOf,
  domainsAfter,
  newTerm,
  compare,
  movement,
  place,
  type Snap,
} from "../lib/research";
import { researchFixture } from "./fixtures/research";
config({ path: ".env.local", quiet: true });
test("Research tracks comparable observations and never infers rank from missing results", () => {
  const d = researchFixture();
  assert.match(breakdown(d.terms[0].history[0], d.host).tip, /选购指南/);
  assert.equal(movement(d.terms[0], d.host), "↑ 3");
  assert.equal(movement(d.terms[1], d.host), "跌出前十");
  const s: Snap = {
    ...manual(
      'rank,title,url\n1,"Guide, 2026",https://vaultlinks.example/guide\n3,Fake,https://shop.example.evil.example',
    ),
    source: "manual",
    at: "2026-12-18",
  };
  const t = { ...d.terms[0], history: [s, ...d.terms[0].history] };
  assert.equal(movement(t, d.host), "—");
  assert.equal(place(s, d.host), "样本未见");
  assert.equal(compare([t], d.host, d.domains[0]).ahead.length, 0);
  assert.equal(hostOf("https://www.Brand.com/p"), "brand.com");
  assert.throws(() => domainsAfter(d.host, d.domains, "blog.shop.example"));
  assert.throws(() => newTerm("  CHAIN   length ", "us", "desktop", d.terms));
  assert.throws(() => newTerm("a", "constructor", "desktop", []));
  assert.equal(
    newTerm("Chain Length", "us", "mobile", d.terms).keyword,
    "chain length",
  );
  for (const input of [
    "",
    "1,test,javascript:alert(1)",
    "1,test,https://a:b@c.example/",
    "1,title,https://a.com\n1,other,https://b.com",
    "12,test,https://a.com",
  ])
    assert.throws(() => manual(input));
});
test("SERP snapshots are store scoped, quota is atomic, failures preserve history and discard credentials", async (t) => {
  const { db } = await import("../lib/server/db");
  const { research, change } = await import("../lib/server/research");
  const userId = randomUUID(),
    id = randomUUID(),
    domain = id + ".myshopify.com",
    owner = { id, userId },
    other = { id: randomUUID(), userId };
  const add = {
    action: "add",
    keyword: "custom pendant",
    device: "mobile",
    market: "ca",
  };
  process.env.SERPAPI_KEY = "fake-serp-test-secret";
  process.env.SERP_RESEARCH_SHOPS = domain;
  process.env.SERP_DAILY_LIMIT = "1";
  let calls = 0;
  t.mock.method(globalThis, "fetch", async (url: string) => {
    calls++;
    const params = new URL(url).searchParams;
    assert.equal(params.get("gl"), "ca");
    assert.equal(params.get("device"), "mobile");
    assert.equal(params.get("q"), add.keyword);
    if (calls > 1)
      return Response.json({ error: process.env.SERPAPI_KEY }, { status: 429 });
    return Response.json({
      search_metadata: { status: "Success" },
      organic_results: [
        {
          position: 2,
          title: "Jewelry",
          link: "https://www.shop.example/item",
        },
        { position: 1, title: "Unsafe", link: "javascript:alert(1)" },
      ],
      related_questions: [{ question: "How to choose?" }],
      related_searches: [{ query: "gold pendant" }],
    });
  });
  await db.user.create({
    data: { id: userId, name: "Research", email: userId + "@example.test" },
  });
  try {
    await db.shop.create({
      data: {
        ...owner,
        domain,
        name: "QA",
        storefront: "https://shop.example",
        shopifyId: randomUUID(),
        connectedAt: new Date(),
      },
    });
    await db.shop.create({
      data: { ...other, domain: other.id + ".myshopify.com", name: "QA2" },
    });
    const termId = await change(owner, add);
    const sample = { termId, action: "sample", confirm: true };
    await assert.rejects(change(other, sample));
    await assert.rejects(change(other, { termId, action: "drop" }));
    await assert.rejects(change(owner, { ...sample, confirm: false }));
    assert.equal(calls, 0);
    const jobs = await Promise.allSettled([
      change(owner, sample),
      change(owner, sample),
    ]);
    assert.equal(jobs.filter((j) => j.status === "fulfilled").length, 1);
    assert.equal(calls, 1);
    const board = await research(owner);
    assert.equal(board.remaining, 0);
    assert.equal(board.terms[0].history[0].rows.length, 1);
    assert.equal(board.terms[0].history[0].questions[0], "How to choose?");
    assert.equal(place(board.terms[0].history[0], board.host), "#2");
    process.env.SERP_DAILY_LIMIT = "2";
    await assert.rejects(change(owner, sample), /采样失败/);
    assert.deepEqual((await research(owner)).terms, board.terms);
    for (let i = 1; i <= 7; i++)
      await change(owner, {
        action: "import",
        termId,
        csv: i + ",Guide,https://shop.example/page",
      });
    const data = await research(owner);
    assert.equal(data.terms[0].history.length, 7);
    assert.equal(movement(data.terms[0], data.host), "↓ 1");
    assert.equal((await research(other)).terms.length, 0);
    assert.ok(!JSON.stringify(data).includes("fake-serp-test-secret"));
    await change(owner, { action: "drop", termId });
    assert.equal(await db.serpSnapshot.count({ where: { termId } }), 0);
  } finally {
    await db.user.delete({ where: { id: userId } });
    await db.$disconnect();
  }
});
