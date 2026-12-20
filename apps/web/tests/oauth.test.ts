import test from "node:test";
import assert from "node:assert/strict";
import { createHmac, randomUUID, randomBytes } from "node:crypto";
import { config } from "dotenv";
config({ path: ".env.local", quiet: true });
test("Shopify OAuth validation, encrypted DB persistence, refresh lock and signed uninstall", async (t) => {
  process.env.SHOPIFY_TOKEN_KEY = randomBytes(32).toString("hex");
  process.env.SHOPIFY_CLIENT_ID = "test-client";
  const secret = (process.env.SHOPIFY_CLIENT_SECRET = randomUUID());
  const { db } = await import("../lib/server/db");
  const {
    startAuthorization,
    finishAuthorization,
    validCallback,
    callbackIssue,
    accessFor,
    unseal,
    uninstall,
  } = await import("../lib/server/oauth");
  const uid = randomUUID(),
    domain = "sg-" + uid + ".myshopify.com",
    sid = randomUUID();
  const gid = String(Math.floor(Math.random() * 1e12));
  await db.user.create({
    data: { name: "Test", email: uid + "@example.test", id: uid },
  });
  try {
    const shop = await db.shop.create({
      data: { userId: uid, name: "QA", domain },
    });
    const first = await (await startAuthorization(shop, sid)).json();
    const start = new URL(first.url);
    assert.equal(start.host, domain);
    assert.equal(start.searchParams.get("scope"), "read_products,read_content");
    const state = start.searchParams.get("state")!;
    const q = new URLSearchParams({
      code: "fake",
      shop: domain,
      state,
      timestamp: String(Math.floor(Date.now() / 1000)),
    });
    // Build the expected wire string independently of the callback implementation.
    q.set("host", "YWRtaW4vYQ==");
    q.set("extra", "a+b/c d&x=1");
    const expected =
      "code=fake&extra=a%2Bb%2Fc%20d%26x%3D1&host=YWRtaW4vYQ%3D%3D&shop=" +
      domain +
      "&state=" +
      state +
      "&timestamp=" +
      q.get("timestamp");
    const sig = createHmac("sha256", secret).update(expected).digest("hex");
    q.set("hmac", sig);
    assert.equal(validCallback(q), true);
    assert.equal(
      callbackIssue(q, (Number(q.get("timestamp")) + 301) * 1000),
      "clock",
    );
    const changedHost = new URLSearchParams(q);
    changedHost.set("host", "YWRtaW4vYg==");
    assert.equal(callbackIssue(changedHost), "signature");
    const invalid = new URLSearchParams(q);
    invalid.set("code", "changed");
    assert.equal(validCallback(invalid), false);
    invalid.append("code", "fake");
    assert.equal(validCallback(invalid), false);
    await assert.rejects(() => finishAuthorization(q, uid, "other"), /changed/);
    await assert.rejects(() => finishAuthorization(q, "other", sid), /state/);
    let exchanges = 0;
    t.mock.method(
      globalThis,
      "fetch",
      async (url: string, options: RequestInit) => {
        assert.equal(new URL(url).hostname, domain);
        if (url.endsWith("/access_token")) {
          exchanges++;
          const params = options.body as URLSearchParams;
          if (exchanges === 1) assert.equal(params.get("expiring"), "1");
          else assert.equal(params.get("refresh_token"), "refresh-one");
          return Response.json({
            access_token: exchanges === 1 ? "access-one" : "access-two",
            refresh_token: exchanges === 1 ? "refresh-one" : "refresh-two",
            scope: "read_products,read_content",
            expires_in: 3600,
            refresh_token_expires_in: 7776000,
          });
        }
        return Response.json({
          data: {
            shop: {
              id: "gid://shopify/Shop/" + gid,
              myshopifyDomain: domain,
              primaryDomain: { url: "https://example.test" },
            },
          },
        });
      },
    );
    const callbacks = await Promise.allSettled([
      finishAuthorization(q, uid, sid),
      finishAuthorization(q, uid, sid),
    ]);
    assert.deepEqual(
      callbacks.filter((c) => c.status === "fulfilled").map((c) => c.value),
      [shop.id],
    );
    assert.equal(exchanges, 1);
    await assert.rejects(() => finishAuthorization(q, uid, sid), /state/);
    const row = await db.shop.findUniqueOrThrow({ where: { id: shop.id } });
    assert.equal(row.shopifyId, "gid://shopify/Shop/" + gid);
    assert.ok(row.tokenBox && !row.tokenBox.includes("access-one"));
    assert.throws(() => unseal("wrong-shop", row.tokenBox!));
    assert.equal(await accessFor(shop.id, uid), "access-one");
    await db.shop.update({
      where: { id: shop.id },
      data: { expiresAt: new Date(0) },
    });
    assert.deepEqual(
      await Promise.all([accessFor(shop.id, uid), accessFor(shop.id, uid)]),
      ["access-two", "access-two"],
    );
    assert.equal(exchanges, 2);
    const raw = Buffer.from(
      JSON.stringify({ id: gid, myshopify_domain: domain }),
    );
    const headers = new Headers({
      "x-shopify-shop-domain": domain,
      "x-shopify-topic": "app/uninstalled",
      "x-shopify-triggered-at": new Date(Date.now() + 1000).toISOString(),
    });
    assert.equal(await uninstall(raw, headers), 401);
    headers.set(
      "x-shopify-hmac-sha256",
      createHmac("sha256", secret).update(raw).digest("base64"),
    );
    const stale = new Headers(headers);
    stale.set(
      "x-shopify-triggered-at",
      new Date(Date.now() - 60000).toISOString(),
    );
    assert.equal(await uninstall(raw, stale), 200);
    assert.equal(await accessFor(shop.id, uid), "access-two");
    assert.equal(await uninstall(raw, headers), 200);
    assert.equal(await uninstall(raw, headers), 200);
    assert.equal(
      (await db.shop.findUniqueOrThrow({ where: { id: shop.id } })).tokenBox,
      null,
    );
    await assert.rejects(() => accessFor(shop.id, uid), /reconnect/);
  } finally {
    await db.user.delete({ where: { id: uid } });
    await db.$disconnect();
  }
});
