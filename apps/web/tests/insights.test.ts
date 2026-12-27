import { test } from "node:test";
import assert from "node:assert/strict";
import { config } from "dotenv";
import { randomUUID } from "node:crypto";
import {
  budget,
  header,
  identity,
  readJourney,
  roi,
  tier,
  valueBoard,
} from "../lib/value";
import { compare } from "../lib/competition";
import { valueFixture } from "./fixtures/insights";
import { recent, period } from "../lib/traffic";
config({ path: ".env.local", quiet: true });
const origin = "https://heyice.example",
  url = origin + "/blogs/style/guide",
  product = origin + "/products/chain";
const items = [
  {
    gid: "a",
    url,
    title: "Guide",
    kind: "博客文章",
    links: [
      product + "?variant=123",
      product + "?utm_source=ig",
      origin + "/collections/style",
      origin + "/pages/returns",
    ],
  },
  { gid: "p", url: product, kind: "商品", title: "Chain" },
  { gid: "p2", url: product + "2", kind: "商品", title: "Pendant" },
];
const { start, end } = recent(new Date(), 7);
const csv = (...rows: string[]) => [header.join(","), ...rows].join("\n");
const line = [
  start,
  url,
  product,
  "sessionPrivate",
  2,
  1,
  "txnPrivate",
  "123.45",
  "USD",
  "direct",
].join(",");
const second = [
  start,
  url,
  product + "2",
  "sessionPrivate",
  3,
  1,
  "other",
  "10.12",
  "USD",
  "assist",
].join(",");
const cost = {
  ai: 5,
  editor: 15,
  images: 20,
  other: 10,
  margin: 60,
  currency: "USD",
};

test("Shopify pagination extracts links only from published blog bodies", async (t) => {
  const { fetchPages } = await import("../lib/server/catalog");
  const shop = { id: "shop", primaryDomain: { url: origin } };
  t.mock.method(globalThis, "fetch", async (_: string, opt: RequestInit) => {
    const req = JSON.parse(String(opt.body)),
      article = {
        id: "one",
        title: "Guide",
        updatedAt: end,
        handle: "guide",
        blog: { handle: "style" },
        body: '<a href="/products/chain?utm_campaign=sale">chain</a><a href="/collections/style">collection</a><a href="https://off.example/x">other</a>',
        isPublished: true,
      };
    const k = req.query.includes("products(")
      ? "products"
      : req.query.includes("articles(")
        ? "articles"
        : "collections";
    const more = k === "articles" && !req.variables.after;
    return Response.json({
      data: {
        shop,
        [k]: {
          nodes:
            k === "articles"
              ? [more ? article : { ...article, id: "two", isPublished: false }]
              : [],
          pageInfo: { hasNextPage: more, endCursor: more ? "page" : null },
        },
      },
    });
  });
  const r = await fetchPages("heyice.myshopify.com", "mock", "shop");
  assert.deepEqual(r.items[0].articleLinks, [
    product,
    origin + "/collections/style",
  ]);
  assert.equal(r.items[1].articleLinks, undefined);
});
test("Order uniqueness, session union and anonymous aggregates", () => {
  const data = readJourney(csv(line, second), origin, items, start, end);
  assert.deepEqual(data.articles[0].total, {
    clicks: 5,
    sessions: 1,
    carts: 1,
    buyers: 1,
    direct: 123.45,
    assisted: 10.12,
    orders: 2,
  });
  assert.doesNotMatch(JSON.stringify(data), /sessionPrivate|txnPrivate/);
  for (const bad of [
    second.replace("other", "txnPrivate"),
    second.replace("USD", "EUR"),
    second.replace(start, "2001-01-01"),
    second.replace("assist", "double"),
    second.replace("10.12", "NaN"),
    second.replace(product, "https://external.example/p"),
    line,
  ])
    assert.throws(() => readJourney(csv(line, bad), origin, items, start, end));
  assert.equal(
    identity(origin + "/collections/mens/products/chain?variant=7", origin),
    product,
  );
  assert.equal(identity("javascript:bad()", origin), "");
});
test("Income never adds paths to landing revenue, mix of currencies or missing rate is explicit", () => {
  const entry = {
    day: start,
    kind: "ga4" as const,
    updatedAt: "",
    payload: {
      currency: "USD",
      zone: "UTC",
      visits: [
        {
          url,
          sessions: 40,
          engaged: 15,
          events: 3,
          purchases: 1,
          purchaseRate: 0.025,
          revenue: 200,
          medium: "referral",
          source: "chatgpt.com",
        },
      ],
    },
  };
  const paths = readJourney(csv(line), origin, items, start, end);
  const board = valueBoard(origin, items, [entry], 1, [], paths),
    r = board.rows[0];
  assert.equal(r.targets.length, 3);
  assert.equal(r.ai, 40);
  assert.equal(r.rate, 2.5);
  assert.equal(r.revenue, 200);
  assert.equal(r.trail?.direct, 123.45);
  assert.deepEqual(roi(budget(cost), r.revenue, board.currency), {
    cost: 50,
    profit: 120,
    roi: 140,
  });
  assert.equal(roi(cost, 200, "AUD").roi, null);
  assert.throws(() => budget({ ...cost, editor: -1 }));
  const alt = {
    ...entry,
    day: end,
    payload: { ...entry.payload, currency: "EUR" },
  };
  assert.equal(
    valueBoard(origin, items, [entry, alt], 2, [], null).rows[0].revenue,
    null,
  );
  assert.equal(
    valueBoard(origin, items, [entry], 2, [], null).rows[0].rate,
    null,
  );
  assert.equal(valueBoard(origin, items, [], 7, [], null).rows[0].clicks, null);
  assert.deepEqual(
    valueFixture(28).rows.map((x) => tier(x, 100, 1)),
    [0, 1, 2, 3],
  );
});
test("Citation domains, competing pages and gaps deduplicate at answer level", () => {
  const a = {
    day: start,
    market: "us",
    target: url,
    channel: "Gemini",
    source: "manual",
    question: "best widths?",
    result: "miss",
    links: [
      "https://r.example/a",
      "https://r.example/a?utm_source=ad",
      "https://blog.r.example/b",
      "https://r.example.evil/b",
      "javascript:bad()",
    ],
  };
  const data = {
    origin,
    domains: ["r.example"],
    samples: [
      a,
      { ...a, links: [...a.links, product], source: "api" },
      { ...a, result: "absent" },
      { ...a, result: "failed" },
    ],
  };
  const r = compare(data);
  assert.deepEqual(
    [r.valid, r.hits, r.both, r.missed, r.excluded],
    [2, 1, 1, 1, 2],
  );
  assert.equal(r.domains[0].count, 2);
  assert.equal(r.pages.find((p) => p.url === "https://r.example/a")?.count, 2);
  assert.equal(r.gaps[0].links.size, 2);
  assert.equal(compare(data, "Gemini", "us", "api").missed, 0);
  assert.equal(compare(data, "ChatGPT").valid, 0);
});
test("Per-shop transactional imports, simulated Google reports, scoped reads and stale writes", async () => {
  const { db } = await import("../lib/server/db");
  const { insights } = await import("../lib/server/insights");
  const userId = randomUUID(),
    id = randomUUID(),
    w = { id, userId };
  await db.user.create({
    data: { id: userId, name: "QA", email: userId + "@example.test" },
  });
  try {
    await db.shop.create({
      data: {
        ...w,
        domain: id + ".myshopify.com",
        name: "QA",
        storefront: origin,
        googleBox: "mock",
        analyticsProperty: "properties/9",
        googleSite: origin + "/",
        connectedAt: new Date(),
      },
    });
    await db.catalogPage.createMany({
      data: items.map(({ links, ...p }) => ({
        ...p,
        ...(links ? { articleLinks: links } : {}),
        shopId: id,
        aliases: [],
        availability: "已发布",
        metaTitle: "",
        metaDescription: "",
        textLength: 1,
        excerpt: "",
        sourceUpdatedAt: start,
      })),
    });
    const run = (action: string, opts: object = {}) =>
      insights(w, start, end, 7, { action, origin, ...opts });
    await db.trafficDay.createMany({
      data: period(start, end).flatMap((day) => [
        {
          shopId: id,
          kind: "overall",
          property: origin + "|" + origin + "/",
          day,
          payload: { pages: [{ url, clicks: 3, impressions: 50 }] },
        },
        ...["9", "8"].map((p) => ({
          shopId: id,
          kind: "ga4",
          property: origin + "|properties/" + p,
          day,
          payload: {
            currency: "USD",
            zone: "UTC",
            visits: [
              {
                url,
                sessions: 11,
                events: 2,
                purchases: 1,
                purchaseRate: 0.01,
                engaged: 5,
                source: "google",
                medium: "organic",
                revenue: 30,
              },
            ],
          },
        })),
      ]),
    });
    assert.equal(
      await insights({ ...w, userId: "else" }, start, end, 7, {
        action: "value",
      }),
      null,
    );
    await assert.rejects(run("cost", { gid: "p", budget: cost }));
    await assert.rejects(
      run("cost", { gid: "a", origin: "https://other.example", budget: cost }),
    );
    await run("cost", { gid: "a", budget: cost });
    const job = { version: "", confirm: true, csv: csv(line, second) };
    const writes = await Promise.allSettled([
      run("import", job),
      run("import", job),
    ]);
    assert.equal(writes.filter((x) => x.status === "fulfilled").length, 1);
    const board = await run("value");
    assert.ok(board && "rows" in board);
    assert.equal(board.rows[0].clicks, 21);
    assert.equal(board.rows[0].revenue, 210);
    assert.deepEqual(board.rows[0].budget, cost);
    assert.equal(board.rows[0].trail?.orders, 2);
    assert.doesNotMatch(
      JSON.stringify(board),
      /mock|txnPrivate|sessionPrivate/,
    );
    await assert.rejects(run("clear", { confirm: true, version: "" }));
    await run("clear", { confirm: true, version: board.version });
    assert.equal(await db.journeyReport.count({ where: { shopId: id } }), 0);
    await db.shop.update({ where: w, data: { connectedAt: null } });
    assert.equal(await run("competition"), null);
  } finally {
    await db.user.delete({ where: { id: userId } });
    await db.$disconnect();
  }
});
