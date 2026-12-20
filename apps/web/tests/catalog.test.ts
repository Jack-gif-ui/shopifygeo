import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { config } from "dotenv";
import { analyse, validDate } from "../lib/analysis";
config({ path: ".env.local", quiet: true });

test("catalog sync is atomic, isolates shops and retains previous URLs without crediting changed URLs", async (t) => {
  process.env.SHOPIFY_TOKEN_KEY = randomBytes(32).toString("hex");
  const { db } = await import("../lib/server/db");
  const { seal } = await import("../lib/server/oauth");
  const { syncShop } = await import("../lib/server/catalog");
  const { readDesk } = await import("../lib/server/desk");
  const userId = randomUUID(),
    id = randomUUID(),
    domain = id + ".myshopify.com",
    shopifyId = "gid://shopify/Shop/" + randomUUID();
  const origin = "https://" + domain;
  const before = origin + "/products/first";
  const expiresAt = new Date(Date.now() + 3600000);
  await db.user.create({
    data: { id: userId, name: "Catalog QA", email: userId + "@example.test" },
  });
  try {
    await db.shop.create({
      data: {
        id,
        userId,
        domain,
        shopifyId,
        name: "QA",
        expiresAt,
        refreshUntil: expiresAt,
        connectedAt: new Date(),
        tokenBox: seal(id, { access: "qa", refresh: "qa" }),
      },
    });
    let mode = "ok",
      calls = 0;
    t.mock.method(
      globalThis,
      "fetch",
      async (url: string, opts: RequestInit) => {
        calls++;
        assert.equal(new URL(url).host, domain);
        const {
          query,
          variables: { after },
        } = JSON.parse(String(opts.body));
        const key = query.includes("products(")
          ? "products"
          : query.includes("articles(")
            ? "articles"
            : "collections";
        const item = {
          id: "p1",
          title: "Shopify",
          handle: "first",
          updatedAt: "2026-01-01",
          description: "Text",
          onlineStoreUrl: mode === "ok" ? before : origin + "/products/second",
        };
        if (mode === "error" && key === "articles")
          return Response.json({ errors: [{ message: "missing scope" }] });
        const nodes =
          key === "products"
            ? after
              ? [{ ...item, id: "p2", onlineStoreUrl: null, status: "DRAFT" }]
              : [item]
            : key === "articles" && mode === "ok"
              ? [
                  {
                    ...item,
                    id: "a",
                    isPublished: true,
                    publishedAt: "2025-12-01T00:00:00Z",
                    blog: { handle: "news" },
                    description: null,
                    body: "<p>hello</p>",
                  },
                ]
              : [];
        const pageInfo = {
          hasNextPage: key === "products" && !after,
          endCursor: "next",
        };
        return Response.json({
          data: {
            shop: { id: shopifyId, primaryDomain: { url: origin } },
            [key]: { nodes, pageInfo },
          },
        });
      },
    );
    await assert.rejects(syncShop(id, randomUUID()));
    assert.equal(calls, 0);
    assert.deepEqual(await syncShop(id, userId), { total: 3, removed: 0 });
    assert.equal(calls, 4);
    assert.equal(
      (
        await db.catalogPage.findFirstOrThrow({
          where: { shopId: id, gid: "a" },
        })
      ).publishedAt,
      "2025-12-01T00:00:00.000Z",
    );
    assert.equal(await readDesk(id, randomUUID()), null);
    await db.searchReport.create({
      data: {
        shopId: id,
        source: "CSV",
        start: "2025-01-01",
        end: "2025-01-31",
        rows: [{ url: before, clicks: 0, impressions: 19 }],
      },
    });
    await db.observation.create({
      data: {
        shopId: id,
        gid: "p1",
        engine: "Gemini",
        question: "q",
        day: "2025-01-01",
        url: before,
        cited: true,
        proof: "answer",
      },
    });
    const desk = await readDesk(id, userId);
    assert.ok(desk);
    const reviews = analyse(desk);
    assert.equal(reviews.find((p) => p.gid === "p1")?.metrics?.clicks, 0);
    assert.equal(reviews.find((p) => p.gid === "p2")?.metrics, undefined);
    assert.equal(reviews.find((p) => p.gid === "a")?.textLength, 5);
    assert.equal(reviews.find((p) => p.gid === "p1")?.cited, 1);
    mode = "error";
    await assert.rejects(syncShop(id, userId));
    assert.deepEqual(await readDesk(id, userId), desk);
    mode = "renamed";
    assert.deepEqual(await syncShop(id, userId), { total: 2, removed: 1 });
    const changed = analyse((await readDesk(id, userId))!);
    const current = changed.find((p) => p.gid === "p1")!;
    assert.deepEqual(current.aliases, [before]);
    assert.equal(current.metrics, undefined);
    assert.equal(current.observed, 0);
    assert.equal(current.history.length, 1);
    assert.equal(changed.find((p) => p.gid === "a")?.active, false);
    assert.equal(validDate("2025-02-29"), false);
  } finally {
    await db.user.delete({ where: { id: userId } });
    await db.$disconnect();
  }
});
