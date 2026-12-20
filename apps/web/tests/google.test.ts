import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { config } from "dotenv";
config({ path: ".env.local", quiet: true });
test("Search Console read-only OAuth, state isolation, property selection and separate AI search snapshots", async (t) => {
  process.env.SHOPIFY_TOKEN_KEY = randomBytes(32).toString("hex");
  process.env.GOOGLE_CLIENT_ID = "temporary-test";
  process.env.GOOGLE_CLIENT_SECRET = randomUUID();
  const { db } = await import("../lib/server/db");
  const { startGoogle, finishGoogle, selectSite, syncGoogle } =
    await import("../lib/server/google");
  const { readDesk } = await import("../lib/server/desk");
  const uid = randomUUID(),
    sid = randomUUID(),
    storefront = "https://www.example.test";
  const entry = {
    siteUrl: "sc-domain:example.test",
    permissionLevel: "siteFullUser",
  };
  assert.equal(
    selectSite(storefront, [entry, { ...entry, siteUrl: storefront + "/" }]),
    storefront + "/",
  );
  assert.equal(selectSite("https://notexample.test", [entry]), undefined);
  assert.equal(
    selectSite(storefront, [
      { ...entry, permissionLevel: "siteUnverifiedUser" },
    ]),
    undefined,
  );
  await db.user.create({
    data: { id: uid, name: "QA", email: uid + "@example.test" },
  });
  try {
    const { id } = await db.shop.create({
      data: {
        name: "GSC",
        domain: uid + ".myshopify.com",
        userId: uid,
        storefront,
        connectedAt: new Date(),
      },
    });
    const url = new URL(await startGoogle(id, uid, sid));
    const scope = "https://www.googleapis.com/auth/webmasters.readonly";
    assert.equal(url.searchParams.get("scope"), scope);
    assert.equal(url.searchParams.get("access_type"), "offline");
    const q = new URLSearchParams({
      state: url.searchParams.get("state")!,
      code: "qa",
    });
    let external = false;
    t.mock.method(
      globalThis,
      "fetch",
      async (url: string, init: RequestInit) => {
        if (url === "https://oauth2.googleapis.com/token") {
          const data = init.body as URLSearchParams;
          if (data.get("grant_type") === "refresh_token") {
            assert.equal(data.get("refresh_token"), "fake-refresh");
            return Response.json({ access_token: "test", scope });
          }
          assert.equal(data.get("code"), "qa");
          return Response.json({
            access_token: "test",
            refresh_token: "fake-refresh",
            scope,
          });
        }
        assert.equal(
          new Headers(init.headers).get("authorization"),
          "Bearer test",
        );
        if (url.endsWith("/sites"))
          return Response.json({ siteEntry: [entry] });
        assert.equal(
          url,
          "https://www.googleapis.com/webmasters/v3/sites/sc-domain%3Aexample.test/searchAnalytics/query",
        );
        const data = JSON.parse(String(init.body));
        assert.deepEqual(data.dimensions, ["page"]);
        assert.equal(data.type, "web");
        assert.equal(
          data.dimensionFilterGroups[0].filters[0].expression,
          "^https://www\\.example\\.test/",
        );
        return Response.json({
          rows: [
            {
              keys: [(external ? "https://other.test" : storefront) + "/page"],
              clicks: data.scope === "overall" ? 12 : 0,
              impressions: 45,
            },
          ],
        });
      },
    );
    await assert.rejects(finishGoogle(q, uid, "wrong-session"));
    await assert.rejects(finishGoogle(q, "other", sid));
    assert.deepEqual(await finishGoogle(q, uid, sid), { id, status: "ok" });
    await assert.rejects(finishGoogle(q, uid, sid));
    const saved = await db.shop.findUniqueOrThrow({ where: { id } });
    assert.ok(saved.googleBox && !saved.googleBox.includes("fake-refresh"));
    const from = "2026-06-01",
      to = "2026-06-30";
    await syncGoogle(id, uid, from, to, "overall");
    await syncGoogle(id, uid, from, to, "generativeAi");
    const all = await readDesk(id, uid, from, to, "overall"),
      ai = await readDesk(id, uid, from, to, "generativeAi");
    assert.equal(all?.report?.rows[0].clicks, 12);
    assert.equal(ai?.report?.rows[0].clicks, 0);
    assert.equal(ai?.periods.length, 2);
    assert.ok(!JSON.stringify(all).includes(saved.googleBox));
    external = true;
    await assert.rejects(
      syncGoogle(id, uid, "2026-07-01", "2026-07-31", "overall"),
    );
    assert.equal(await db.searchReport.count({ where: { shopId: id } }), 2);
  } finally {
    await db.user.delete({ where: { id: uid } });
    await db.$disconnect();
  }
});

test("GA and GSC consent work independently and preserve the other resource during refresh and reauthorization", async (t) => {
  process.env.SHOPIFY_TOKEN_KEY = randomBytes(32).toString("hex");
  process.env.GOOGLE_CLIENT_ID = "temporary-test";
  process.env.GOOGLE_CLIENT_SECRET = randomUUID();
  const { db } = await import("../lib/server/db");
  const { startGoogle, finishGoogle, grantStatus } =
    await import("../lib/server/google");
  const { resources } = await import("../lib/server/traffic");
  const { shopList } = await import("../lib/server/directory");
  const userId = randomUUID(),
    session = randomUUID(),
    origin = "https://example.test",
    site = origin + "/",
    property = "properties/123";
  const scopes = {
    ga: "https://www.googleapis.com/auth/analytics.readonly",
    gsc: "https://www.googleapis.com/auth/webmasters.readonly",
  };
  const calls: string[] = [];
  let noSite = false;
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    if (url.endsWith("/token")) {
      const params = init.body as URLSearchParams;
      const source = (params.get("code") ||
        params.get("refresh_token")?.split("-")[0]) as keyof typeof scopes;
      return Response.json({
        access_token: source,
        scope: scopes[source],
        refresh_token: source + "-" + randomUUID(),
      });
    }
    const auth = new Headers(init.headers).get("authorization");
    if (url.endsWith("/sites")) {
      assert.equal(auth, "Bearer gsc");
      calls.push("sites");
      return Response.json({
        siteEntry: noSite
          ? []
          : [{ siteUrl: site, permissionLevel: "siteOwner" }],
      });
    }
    assert.equal(auth, "Bearer ga");
    if (url.endsWith("/userinfo"))
      return Response.json({
        email: "test@example.test",
        email_verified: true,
      });
    assert.ok(url.includes("accountSummaries"));
    return Response.json({
      accountSummaries: [
        {
          displayName: "Test",
          propertySummaries: [{ displayName: "GA", property }],
        },
      ],
    });
  });
  await db.user.create({
    data: { id: userId, email: userId + "@example.test", name: "Testing" },
  });
  try {
    const { id } = await db.shop.create({
      data: {
        userId,
        name: "Shop",
        domain: userId + ".myshopify.com",
        storefront: origin,
        connectedAt: new Date(),
      },
    });
    const where = { id, userId };
    async function consent(source: keyof typeof scopes) {
      const url = new URL(await startGoogle(id, userId, session, source));
      assert.equal(
        url.searchParams.get("scope"),
        source === "ga" ? scopes.ga + " openid email" : scopes.gsc,
      );
      return (
        await finishGoogle(
          new URLSearchParams({
            state: url.searchParams.get("state")!,
            code: source,
          }),
          userId,
          session,
        )
      ).status;
    }
    assert.equal(await consent("ga"), "ok");
    assert.deepEqual(grantStatus(await db.shop.findUniqueOrThrow({ where })), {
      gsc: false,
      ga: true,
    });
    await resources(where, { property, site: "" });
    assert.deepEqual(calls, []);
    noSite = true;
    assert.equal(await consent("gsc"), "property");
    assert.equal(
      (await db.shop.findUniqueOrThrow({ where })).analyticsProperty,
      property,
    );
    noSite = false;
    assert.equal(await consent("gsc"), "ok");
    assert.equal(
      (await db.shop.findUniqueOrThrow({ where })).analyticsProperty,
      property,
    );
    for (let n = 0; n < 2; n++) {
      const choices = await resources(where);
      assert.equal(choices.search?.[0]?.value, site);
      assert.equal(choices.ga?.[0]?.value, property);
    }
    assert.equal(await consent("ga"), "ok");
    const [shop] = await shopList(userId);
    assert.equal(shop.google.site, true);
    assert.equal(shop.google.property, false);
    assert.equal(shop.google.ga, true);
    assert.equal(JSON.stringify(shop).includes("googleBox"), false);
  } finally {
    await db.user.delete({ where: { id: userId } });
    await db.$disconnect();
  }
});
