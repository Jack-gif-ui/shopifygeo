import { test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { config } from "dotenv";
import { issues, changeCount, linkSuggestions } from "../lib/audit";
import {
  targets,
  validOrigin,
  publicAddress,
  crawl,
} from "../lib/server/audit-crawl";
import { extract } from "../lib/server/audit-html";
import { auditFixture } from "./fixtures/audit";
config({ path: ".env.local", quiet: true });
const origin = "https://shop.example",
  url = origin + "/products/chain";
const home = { url: origin + "/", kind: "首页", title: "Shop" };
const item = { url, kind: "商品", title: "Chain" };
const reply = (body: string, status = 200) => ({
  status,
  body,
  contentType: "text/html",
});
test("audit scopes storefront and catalog URLs, constrains network address and parses SEO markup", () => {
  for (const ip of [
    "127.0.0.1",
    "10.1.1.1",
    "192.168.1.1",
    "169.254.169.254",
    "::1",
    "0.0.0.0",
    "100.64.0.1",
    "224.0.0.1",
  ])
    assert.equal(publicAddress(ip), false);
  assert.ok(publicAddress("8.8.8.8"));
  for (const host of [
    "http://shop.example",
    "https://127.0.0.1",
    "https://shop.example:3000",
    "https://shop.example/x",
  ])
    assert.equal(validOrigin(host), false);
  assert.deepEqual(
    targets(origin, [
      item,
      item,
      ...[
        "https://other.example/products/a",
        url + "?q=x",
        origin + "/cart",
        origin + "/products/a%2fb",
      ].map((url) => ({ ...item, url })),
    ]),
    [item],
  );
  const f = extract(
    url,
    '<title>A &amp; B</title><link rel="canonical" href="/products/chain"><meta name="robots" content="noindex, follow"><h1>Chain</h1><a href="/?utm_campaign=ad#abc">shop</a><a href="/">more</a><a href="//example.org/">out</a><script type="application/ld+json">{"@graph":[{"@type":["Product","ProductGroup"]}]}</script><script type="application/ld+json">wrong</script>',
    "otherbot: nofollow",
  );
  assert.equal(f.title, "A & B");
  assert.deepEqual(f.canonicals, [url]);
  assert.deepEqual(f.out, [origin + "/"]);
  assert.deepEqual(f.types, ["Product", "ProductGroup"]);
  assert.equal(f.invalidJson, 1);
  assert.ok(f.noindex && !f.nofollow);
  assert.ok(extract(url, "", "googlebot: none").noindex);
  const [a, b] = auditFixture().runs;
  assert.ok(changeCount(a, b)?.cleared);
  assert.equal(changeCount(a, { ...b, pages: b.pages.slice(1) }), null);
});
test("audit suggests only relevant reachable sources for disconnected pages", () => {
  const { pages } = auditFixture().runs[0];
  const pendant = pages[4];
  assert.deepEqual(
    linkSuggestions(pendant, pages).map((s) => s.shared),
    [["custom"]],
  );
  assert.deepEqual(linkSuggestions(pages[2], pages), []);
  pages[0].facts!.nofollow = true;
  assert.deepEqual(linkSuggestions(pendant, pages), []);
  pages[1].title = "定制吊坠系列";
  pendant.title = "男士吊坠";
  assert.deepEqual(
    linkSuggestions(pendant, pages).map((s) => s.shared),
    [["吊坠"]],
  );
});
test("audit respects robots, throttling, failed responses and broken links in a bounded graph", async () => {
  const calls: string[] = [];
  const list = [
    home,
    item,
    ...["private", "redirect", "busy", "later"].map((k) => ({
      ...item,
      url: origin + "/products/" + k,
    })),
  ];
  const { pages } = await crawl(
    origin,
    list,
    async (u) => {
      calls.push(u);
      if (u.endsWith("/robots.txt"))
        return {
          status: 200,
          contentType: "text/plain",
          body: "User-agent: *\nDisallow: /products/private\n\nUser-agent: Googlebot\nDisallow: /products/chain",
        };
      if (u === origin + "/")
        return reply(
          '<a href="/products/chain">One</a><a href="/products/chain">Two</a>',
        );
      if (u === url) return reply("", 404);
      if (u.endsWith("redirect"))
        return { ...reply("", 302), location: "https://other.example/next" };
      return reply("", 429);
    },
    0,
  );
  assert.deepEqual(calls, [
    origin + "/robots.txt",
    origin + "/",
    url,
    list[3].url,
    list[4].url,
  ]);
  assert.ok(pages[1].robotBlocked);
  assert.equal(pages[1].depth, 1);
  assert.deepEqual(pages[1].incoming, [origin + "/"]);
  assert.match(pages[2].failure, /robots/);
  assert.match(pages[5].failure, /停止/);
  assert.ok(issues(pages[0], pages).some((i) => i.name === "指向失效页面"));
  await assert.rejects(crawl(origin, list, async () => reply("", 503), 0));
});
test("audit and URL inspection require current shop, user confirmation and latest scoped snapshot", async (t) => {
  process.env.GOOGLE_CLIENT_ID = "qa";
  process.env.GOOGLE_CLIENT_SECRET = randomUUID();
  process.env.SHOPIFY_TOKEN_KEY = randomBytes(32).toString("hex");
  const { db } = await import("../lib/server/db");
  const { seal } = await import("../lib/server/oauth");
  const { audit } = await import("../lib/server/audit");
  const id = randomUUID(),
    userId = randomUUID(),
    owner = { id, userId },
    site = origin + "/";
  const scan = { action: "scan", batch: 1, confirm: true };
  const requests: string[] = [];
  const fake = async (host: string) => {
    assert.equal(host, origin);
    return async (u: string) => {
      requests.push(u);
      return u.endsWith("robots.txt") ? reply("", 404) : reply("<h1>Shop</h1>");
    };
  };
  await db.user.create({
    data: { name: "QA", email: userId + "@example.test", id: userId },
  });
  try {
    await db.shop.create({
      data: {
        ...owner,
        domain: id + ".myshopify.com",
        shopifyId: randomUUID(),
        name: "test",
        storefront: origin,
        connectedAt: new Date(),
        catalogAt: new Date(),
        googleSite: site,
        googleBox: seal("gsc:" + id, { access: "temp", refresh: "refresh" }),
      },
    });
    await assert.rejects(audit(owner, { ...scan, confirm: false }, fake));
    await assert.rejects(audit({ ...owner, userId: randomUUID() }, scan, fake));
    assert.equal(requests.length, 0);
    const results = await Promise.allSettled([
      audit(owner, scan, fake),
      audit(owner, scan, fake),
    ]);
    assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
    assert.deepEqual(requests, [origin + "/robots.txt", origin + "/"]);
    const board = await audit(owner, { action: "read" });
    assert.equal(board.runs.length, 1);
    const check = {
      action: "inspect",
      confirm: true,
      runId: board.runs[0].id,
      url: site,
    };
    let count = 0;
    t.mock.method(
      globalThis,
      "fetch",
      async (endpoint: string, init: RequestInit) => {
        count++;
        if (endpoint.includes("oauth2.googleapis.com"))
          return Response.json({ access_token: "test" });
        assert.equal(
          endpoint,
          "https://searchconsole.googleapis.com/v1/urlInspection/index:inspect",
        );
        assert.deepEqual(JSON.parse(String(init.body)), {
          inspectionUrl: site,
          siteUrl: site,
          languageCode: "zh-CN",
        });
        return Response.json({
          inspectionResult: {
            indexStatusResult: {
              verdict: "PASS",
              coverageState: "Indexed",
              googleCanonical: site,
            },
          },
        });
      },
    );
    await assert.rejects(
      audit(owner, { ...check, url: "https://other.example/" }),
    );
    await assert.rejects(audit(owner, { ...check, runId: "stale" }));
    assert.equal(count, 0);
    const checked = await audit(owner, check);
    assert.equal(checked.runs[0].pages[0].inspection?.verdict, "PASS");
    assert.equal(count, 2);
    await assert.rejects(audit(owner, check));
    await db.shop.update({ where: owner, data: { googleBox: null } });
    assert.equal(
      (await audit(owner, { action: "read" })).runs[0].pages[0].inspection,
      undefined,
    );
  } finally {
    await db.user.delete({ where: { id: userId } });
    await db.$disconnect();
  }
});
