import { test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { config } from "dotenv";
import { analyse, type Slice } from "../lib/gsc";
import { recent, shift } from "../lib/traffic";
config({ path: ".env.local", quiet: true });
const filter = { end: "2026-12-15", size: 7, device: "", country: "" };
const url = "https://shop.example/p";
const point = {
  url,
  clicks: 1,
  impressions: 100,
  position: 10,
  device: "MOBILE",
  country: "USA",
};
const data: Slice[] = Array.from({ length: 14 }, (_, i) => ({
  day: shift(filter.end, -i),
  limited: false,
  kind: "pages",
  payload:
    i < 7
      ? [
          point,
          {
            ...point,
            url: url + "?utm_source=ad",
            position: 6,
            clicks: 0,
            impressions: 300,
          },
        ]
      : [{ ...point, clicks: 3 }],
}));
test("compare complete periods, weight ranks and preserve absent values independently of AI totals", async () => {
  const board = await analyse(
    [
      ...data,
      {
        day: filter.end,
        kind: "ai",
        limited: false,
        payload: [{ ...point, position: undefined, clicks: 0 }],
      },
    ],
    filter,
  );
  assert.equal(board.pages.total, 1);
  const r = board.pages.detail[0];
  assert.equal(r.position, 7);
  assert.equal(r.ctr, 1 / 400);
  assert.equal(r.movement, 3);
  assert.deepEqual(r.flags, ["low", "decay"]);
  assert.equal(board.pages.summary?.impressions, 2800);
  assert.equal(board.ai.summary?.position, null);
  assert.equal(board.ai.summary?.clicks, 0);
  assert.equal(board.terms.summary, null);
  for (const incomplete of [
    data.slice(0, -1),
    [{ ...data[0], limited: true }, ...data.slice(1)],
  ]) {
    const item = (await analyse(incomplete, filter)).pages.detail[0];
    assert.equal(item.prior, null);
    assert.deepEqual(item.flags, ["low"]);
  }
});
test("overlap requires common query, market and device; unrelated URLs and variants stay distinct", async () => {
  const p = { ...point, query: "chain" };
  const slices: Slice[] = [
    {
      day: filter.end,
      limited: false,
      kind: "terms",
      payload: [
        p,
        { ...p, url: url + "?variant=1" },
        { ...p, url: url + "2", country: "AUS" },
        { ...p, url: url + "3", device: "DESKTOP" },
        { ...p, url: url + "4", query: "earrings", position: 21 },
      ],
    },
  ];
  const board = await analyse(slices, filter);
  assert.equal(
    board.terms.detail.filter((r) => r.flags.includes("overlap")).length,
    2,
  );
  assert.equal(
    board.terms.detail.filter((r) => r.flags.includes("near")).length,
    4,
  );
  assert.equal(
    (await analyse(slices, { ...filter, country: "AUS", device: "MOBILE" }))
      .terms.total,
    1,
  );
  assert.equal(board.pages.summary, null);
});
test("explicit backfill, retries, lease, owner and property isolation, no secrets or partial overwrites", async (t) => {
  process.env.GOOGLE_CLIENT_ID = "qa";
  process.env.GOOGLE_CLIENT_SECRET = randomUUID();
  process.env.SHOPIFY_TOKEN_KEY = randomBytes(32).toString("hex");
  const { db } = await import("../lib/server/db");
  const { seal } = await import("../lib/server/oauth");
  const { gsc } = await import("../lib/server/gsc");
  const id = randomUUID(),
    userId = randomUUID(),
    where = { id, userId },
    origin = "https://shop.example",
    site = origin + "/",
    day = recent().end;
  const sync = { action: "sync", day, confirm: true, site },
    read = { action: "read" };
  const calls: string[] = [];
  let bad = true;
  t.mock.method(
    globalThis,
    "fetch",
    async (endpoint: string, init: RequestInit) => {
      if (endpoint.includes("oauth2.googleapis.com"))
        return Response.json({ access_token: "mock-secret" });
      assert.equal(
        endpoint,
        "https://www.googleapis.com/webmasters/v3/sites/" +
          encodeURIComponent(site) +
          "/searchAnalytics/query",
      );
      const b = JSON.parse(String(init.body));
      assert.equal(b.startDate, b.endDate);
      assert.equal(b.aggregationType, "byPage");
      assert.equal(
        b.dimensionFilterGroups[0].filters[0].expression,
        "^https://shop\\.example/",
      );
      const term = b.dimensions.includes("query"),
        ai = b.scope === "generativeAi";
      calls.push(ai ? "ai" : term ? "terms" : "pages");
      const keys = [
        bad && term ? "https://wrong.example/p" : url,
        "usa",
        "MOBILE",
        ...(term ? ["chain"] : []),
      ];
      return Response.json({
        rows: [
          { keys, impressions: 220, clicks: 3, ...(ai ? {} : { position: 4 }) },
        ],
      });
    },
  );
  await db.user.create({
    data: { id: userId, email: userId + "@example.test", name: "QA" },
  });
  try {
    await db.shop.create({
      data: {
        ...where,
        name: "test",
        domain: id + ".myshopify.com",
        shopifyId: randomUUID(),
        connectedAt: new Date(),
        storefront: origin,
        googleSite: site,
        googleBox: seal("gsc:" + id, { access: "temp", refresh: "refresh" }),
      },
    });
    await assert.rejects(gsc({ ...where, userId: randomUUID() }, sync));
    for (const b of [
      { confirm: false },
      { site: "bad" },
      { day: shift(day, 1) },
      { day: shift(day, -450) },
    ])
      await assert.rejects(gsc(where, { ...sync, ...b }));
    await db.shop.update({
      where,
      data: { trafficLease: new Date(Date.now() + 30000) },
    });
    await assert.rejects(gsc(where, sync));
    await db.shop.update({ where, data: { trafficLease: null } });
    assert.equal(calls.length, 0);
    await assert.rejects(gsc(where, sync), /关键词/);
    assert.equal(await db.gscSlice.count({ where: { shopId: id } }), 2);
    bad = false;
    await gsc(where, sync);
    await gsc(where, sync);
    assert.deepEqual(calls, ["pages", "terms", "ai", "terms"]);
    bad = true;
    await assert.rejects(gsc(where, { ...sync, force: true }));
    const result = await gsc(where, read);
    assert.ok("board" in result && result.board);
    assert.equal(result.board.terms.detail[0].query, "chain");
    assert.equal(result.board.ai.summary?.position, null);
    assert.doesNotMatch(
      JSON.stringify(result),
      /mock-secret|googleBox|refresh/,
    );
    await db.shop.update({
      where,
      data: { googleSite: "sc-domain:shop.example" },
    });
    const after = await gsc(where, read);
    assert.ok("board" in after && after.board);
    assert.equal(after.board.pages.total, 0);
    await db.shop.update({ where, data: { googleBox: null } });
    assert.equal((await gsc(where, read)).site, null);
  } finally {
    await db.user.delete({ where: { id: userId } });
    await db.$disconnect();
  }
});
