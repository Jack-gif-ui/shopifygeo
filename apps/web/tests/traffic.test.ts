import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { config } from "dotenv";
import { aggregate, channel, period, recent, shift } from "../lib/traffic";

config({ path: ".env.local", quiet: true });
test("source allowlist, dates and absence do not inflate AI traffic", () => {
  assert.equal(channel("https://chatgpt.com/", "referral"), "ChatGPT");
  assert.equal(channel("gemini.google.com", "referral"), "Gemini");
  assert.equal(channel("www.perplexity.ai", "referral"), "Perplexity");
  assert.equal(channel("chatgpt.com.attacker.test", "referral"), "其他来源");
  assert.equal(channel("chatgpt.com", "paid_social"), "其他来源");
  assert.equal(channel("google", "organic"), "其他来源");
  assert.equal(channel("(direct)", "(none)"), "无法归因");
  assert.throws(() => period("2025-02-29", "2025-03-02"));
  assert.throws(() => period("2025-02-01", "2025-03-04"));
  const origin = "https://shop.example",
    url = origin + "/item";
  const r = aggregate(
    origin,
    [{ url, title: "长标题" }],
    [],
    [{ links: [], result: "failed", source: "api" }],
  );
  assert.equal(r.pages[0].citations, undefined);
  assert.equal(r.totals.ga4, undefined);
});
test("GA4 rejects incomplete pages and restricted reports", async (t) => {
  const { gaDays } = await import("../lib/server/traffic-google");
  let denied = false;
  t.mock.method(globalThis, "fetch", async () =>
    Response.json(
      denied
        ? {
            metadata: {
              schemaRestrictionResponse: { activeMetricRestrictions: [{}] },
            },
          }
        : { rowCount: 2, rows: [] },
    ),
  );
  for (const value of [false, true]) {
    denied = value;
    await assert.rejects(
      gaDays("test", "properties/1", "https://shop.example", ["2026-05-19"]),
    );
  }
});
test("Google authorization, scoped daily refresh, partial failure, CSV fallback and attribution", async (t) => {
  process.env.SHOPIFY_TOKEN_KEY = randomBytes(32).toString("hex");
  process.env.GOOGLE_CLIENT_ID = "qa";
  process.env.GOOGLE_CLIENT_SECRET = randomUUID();
  const { db } = await import("../lib/server/db");
  const { startGoogle, finishGoogle } = await import("../lib/server/google");
  const { disconnectGoogle } = await import("../lib/server/shops");
  const { resources, syncTraffic, readTraffic } =
    await import("../lib/server/traffic");
  const userId = randomUUID(),
    sid = randomUUID(),
    storefront = "https://shop.example",
    url = storefront + "/shirt",
    property = "properties/456",
    site = storefront + "/";
  const end = recent().end,
    start = shift(end, -1);
  await db.user.create({
    data: { id: userId, name: "QA", email: userId + "@example.test" },
  });
  try {
    const { id } = await db.shop.create({
      data: {
        userId,
        domain: userId + ".myshopify.com",
        name: "TEST",
        storefront,
      },
    });
    const where = { id, userId };
    for (const source of ["gsc", "ga"] as const) {
      await assert.rejects(startGoogle(id, userId, sid, source));
    }
    await db.shop.update({ where, data: { connectedAt: new Date() } });
    for (const source of ["gsc", "ga"] as const) {
      const params = new URL(await startGoogle(id, userId, sid, source))
        .searchParams;
      assert.equal(
        new URL(params.get("redirect_uri")!).pathname,
        "/api/google/callback",
      );
      assert.equal(params.get("access_type"), "offline");
      const scopes = params.get("scope")!.split(" ");
      assert.equal(
        scopes.includes("https://www.googleapis.com/auth/webmasters.readonly"),
        source === "gsc",
      );
      assert.equal(
        scopes.includes("https://www.googleapis.com/auth/analytics.readonly"),
        source === "ga",
      );
    }
    let fail = false,
      called = 0;
    const consent = new URL(await startGoogle(id, userId, sid, "both"));
    const scope = consent.searchParams.get("scope")!;
    assert.ok(
      scope.includes("analytics.readonly") &&
        scope.includes("webmasters.readonly"),
    );
    t.mock.method(
      globalThis,
      "fetch",
      async (link: string, init: RequestInit) => {
        if (link.endsWith("/token"))
          return Response.json({
            scope,
            access_token: "access",
            refresh_token: "never-expose",
          });
        if (link.endsWith("/userinfo"))
          return Response.json({
            email: "tester@example.test",
            email_verified: true,
          });
        if (link.endsWith("/sites"))
          return Response.json({
            siteEntry: [site, "https://others.example/"].map((siteUrl) => ({
              siteUrl,
              permissionLevel: "siteOwner",
            })),
          });
        if (link.includes("accountSummaries"))
          return Response.json({
            accountSummaries: [
              {
                displayName: "Account",
                propertySummaries: [{ displayName: "GA4 Shop", property }],
              },
            ],
          });
        const body = JSON.parse(String(init.body));
        if (link.endsWith("/query")) {
          if (body.scope === "generativeAi" && fail)
            return new Response("", { status: 429 });
          const ai = body.scope === "generativeAi";
          const key = body.dimensions[1] === "page" ? url : "shirts";
          return Response.json({
            rows: [
              {
                keys: [start, key],
                clicks: ai ? 0 : 3,
                impressions: 10,
                position: 1,
              },
              {
                keys: [end, key],
                clicks: ai ? 1 : 4,
                impressions: 30,
                position: 5,
              },
            ],
          });
        }
        if (link.endsWith(":runReport")) {
          called++;
          assert.equal(
            body.dimensionFilter.filter.stringFilter.value,
            "shop.example",
          );
          if (fail) return new Response("", { status: 403 });
          const audience = body.metrics[0].name === "totalUsers";
          const date = end.replaceAll("-", "");
          const vals = (a: string[]) => a.map((value) => ({ value }));
          return Response.json({
            rowCount: audience ? 1 : 2,
            metadata: { currencyCode: "USD", timeZone: "Europe/London" },
            rows: audience
              ? [{ dimensionValues: vals([date]), metricValues: vals(["7"]) }]
              : ["chatgpt.com", "(direct)"].map((source) => ({
                  dimensionValues: vals([
                    date,
                    "/shirt?utm_source=example",
                    source,
                    "referral",
                  ]),
                  metricValues: vals([
                    "5",
                    "4",
                    "1",
                    "1",
                    "25.5",
                    "3",
                    "2",
                    "0.2",
                  ]),
                })),
          });
        }
        throw Error("unexpected");
      },
    );
    const q = new URLSearchParams({
      state: consent.searchParams.get("state")!,
      code: "test",
    });
    await assert.rejects(finishGoogle(q, userId, "other"));
    assert.equal((await finishGoogle(q, userId, sid)).status, "ok");
    await assert.rejects(finishGoogle(q, userId, sid));
    assert.deepEqual((await resources(where)).search, [
      { label: site, value: site },
    ]);
    await assert.rejects(
      resources(where, { site, property: "properties/999" }),
    );
    await resources(where, { site, property });
    await db.shop.update({ where, data: { trafficNext: new Date(0) } });
    const runs = await Promise.allSettled([
      syncTraffic(where, start, end, true),
      syncTraffic(where, start, end, true),
    ]);
    assert.equal(runs.filter((r) => r.status === "fulfilled").length, 1);
    assert.equal(called, 2);
    await db.searchReport.create({
      data: {
        shopId: id,
        start,
        end,
        scope: "overall",
        source: "GSC CSV",
        rows: [{ url, clicks: 99, impressions: 100 }],
      },
    });
    await db.watch.create({
      data: {
        shopId: id,
        target: url,
        question: "QA",
        market: "us",
        byDomain: false,
        channels: ["ChatGPT"],
        samples: {
          create: {
            capturedAt: new Date(end),
            channel: "ChatGPT",
            source: "manual",
            result: "hit",
            links: [url, url + "#sec"],
            answer: "answer",
          },
        },
      },
    });
    await assert.rejects(readTraffic({ id, userId: "other" }, start, end));
    const report = await readTraffic(where, start, end);
    assert.equal(report.account, "tester@example.test");
    assert.ok(!JSON.stringify(report).includes("never-expose"));
    assert.equal(report.totals.overall?.clicks, 7);
    assert.equal(report.keywords[0].position, 4);
    assert.equal(report.totals.generativeAi?.clicks, 1);
    assert.equal(report.totals.generativeAi?.position, undefined);
    assert.equal(report.pages.length, 1);
    assert.equal(report.pages[0].citations, 1);
    assert.equal(report.pages[0].manualCitations, 1);
    assert.equal(report.pages[0].apiCitations, undefined);
    assert.equal(
      report.pages[0].sources.find((s) => s.group === "ChatGPT")?.stats.revenue,
      25.5,
    );
    assert.equal(report.totals.ai?.sessions, 5);
    assert.equal(report.totals.ga4?.sessions, 10);
    assert.equal(report.totals.ai?.revenue, 25.5);
    assert.equal(report.currency, "USD");
    assert.equal(
      report.trend.find((t) => t.day === end && t.kind === "ga4")?.users,
      7,
    );
    const { readCommerce } = await import("../lib/server/commerce");
    const { analyse, initial } = await import("../lib/commerce");
    await assert.rejects(
      readCommerce({ ...where, userId: "other" }, { end, days: 7 }),
    );
    const commerce = await readCommerce(where, { end, days: 7 });
    assert.ok(commerce);
    assert.equal(analyse(commerce.board, initial).now?.checkouts, 4);
    assert.equal(analyse(commerce.board, initial).now?.buySessions, 2);
    assert.ok(!JSON.stringify(commerce).includes("never-expose"));
    await assert.rejects(
      syncTraffic(where, start, end, false, {
        origin: storefront,
        property: "properties/999",
      }),
    );
    assert.deepEqual(
      (
        await syncTraffic(where, start, end, false, {
          origin: storefront,
          property,
        })
      ).ok,
      ["ga4"],
    );
    const gap = { origin: storefront, property: site, gap: "overall" as const };
    const prior = await db.shop.findUniqueOrThrow({ where });
    await assert.rejects(syncTraffic(where, start, end, false, gap), /changed/);
    await assert.rejects(
      syncTraffic({ ...where, userId: "different" }, start, end, false, gap),
    );
    await assert.rejects(
      syncTraffic(where, start, end, false, {
        ...gap,
        property: "https://other.example/",
      }),
    );
    await db.trafficDay.deleteMany({ where: { shopId: id, kind: "overall" } });
    const beforeFill = called;
    const repair = await syncTraffic(where, start, end, false, gap);
    assert.deepEqual(repair.ok, ["overall"]);
    assert.equal(called, beforeFill);
    assert.equal(
      (await readTraffic(where, start, end)).totals.overall?.clicks,
      7,
    );
    const after = await db.shop.findUniqueOrThrow({ where });
    assert.equal(after.trafficLease, null);
    assert.deepEqual(after.trafficStatus, prior.trafficStatus);
    assert.deepEqual(after.trafficNext, prior.trafficNext);
    fail = true;
    const outcome = await syncTraffic(where, start, end);
    assert.deepEqual(outcome.errors, ["generativeAi", "ga4"]);
    assert.deepEqual(outcome.ok, ["overall"]);
    assert.equal(
      (await readTraffic(where, start, end)).totals.ga4?.revenue,
      51,
    );
    assert.equal(await db.trafficDay.count({ where: { shopId: id } }), 6);
    await db.shop.update({ where, data: disconnectGoogle });
    assert.equal(await readCommerce(where, { end, days: 7 }), null);
    const disconnected = await readTraffic(where, start, end);
    assert.equal(disconnected.next, undefined);
    assert.equal(disconnected.authorized, false);
    assert.equal(disconnected.totals.ga4, undefined);
    assert.equal(disconnected.totals.overall?.clicks, 99);
  } finally {
    await db.user.delete({ where: { id: userId } });
    await db.$disconnect();
  }
});
