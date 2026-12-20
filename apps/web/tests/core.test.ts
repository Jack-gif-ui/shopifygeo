import test from "node:test";
import assert from "node:assert/strict";
import { parseGsc } from "../lib/csv";
import { report, dates, ratio } from "../lib/metrics";
import { readCatalog, shopEndpoint } from "../lib/shopify";
import { POST } from "../app/api/shopify/route";
test("URLs, days and platforms reconcile", () => {
  for (const n of dates) {
    const { period, rows, total, sources } = report(n);
    assert.equal(period.length, n);
    assert.equal(report(n, n).period.length, n);
    assert.ok(report(n, n).period.at(-1)!.date < period[0].date);
    assert.equal(
      sources.reduce((a, b) => a + b),
      total.cites,
    );
    assert.equal(
      rows.reduce((sum, r) => sum + r.clicks, 0),
      total.clicks,
    );
    for (const day of period)
      for (const row of day.rows) {
        assert.ok(
          row.aiClicks <= row.clicks && row.aiImpressions <= row.impressions,
        );
        assert.equal(
          row.cites,
          row.sources.reduce((a, b) => a + b),
        );
      }
  }
  assert.equal(ratio(1, 0), "—");
});
test("accepts English + Chinese, rejects duplicates, bad data, non-web links", () => {
  assert.deepEqual(
    parseGsc(
      '\uFEFFTop pages,Clicks,Impressions\r\nhttps://example.org/blog,33,"2,420"',
    ),
    [{ url: "https://example.org/blog", clicks: 33, impressions: 2420 }],
  );
  const head = "网页,点击次数,展示次数\n";
  assert.equal(parseGsc(head + "https://example.org/blog,0,0")[0].clicks, 0);
  for (const s of [
    "file:///tmp/test,1,2",
    "https://a.com,-1,0",
    "https://a.com,5,10\nhttps://a.com/#fragment,5,10",
    "not a URL,4,3",
  ])
    assert.throws(() => parseGsc(head + s));
});
test("shop endpoint only accepts shop subdomain", () => {
  assert.throws(() => shopEndpoint("bad.myshopify.com.evil.org"));
  assert.throws(() => shopEndpoint("user@shop.myshopify.com"));
  assert.ok(
    shopEndpoint("my-shop.myshopify.com").startsWith(
      "https://my-shop.myshopify.com/",
    ),
  );
});
test("untrusted requests never reach Shopify", async () => {
  const res = await POST(
    new Request("http://127.0.0.1:3210/api/shopify", {
      method: "POST",
      headers: { host: "127.0.0.1:3210", origin: "https://example.org" },
    }),
  );
  assert.equal(res.status, 403);
});
test("Shopify read-only contract and mapping", async (t) => {
  const fetch = t.mock.method(
    globalThis,
    "fetch",
    async (url: string, options: RequestInit) => {
      assert.ok(url.endsWith("/graphql.json"));
      assert.equal(options.redirect, "error");
      assert.doesNotMatch(String(options.body), /mutation/i);
      return Response.json({
        data: {
          shop: {
            name: "Example",
            primaryDomain: { url: "https://example.org/" },
          },
          products: {
            nodes: [{ id: "p1", title: "Dress", onlineStoreUrl: null }],
            pageInfo: { hasNextPage: false },
          },
          articles: {
            nodes: [
              {
                id: "a1",
                title: "Guide",
                handle: "guide",
                blog: { handle: "tips" },
                isPublished: true,
              },
            ],
            pageInfo: { hasNextPage: true },
          },
        },
      });
    },
  );
  const data = await readCatalog("example.myshopify.com", "test-token");
  assert.equal(fetch.mock.callCount(), 1);
  assert.equal(data.products[0].url, "");
  assert.equal(data.articles[0].url, "https://example.org/blogs/tips/guide");
  assert.equal(data.hasMore, true);
});
