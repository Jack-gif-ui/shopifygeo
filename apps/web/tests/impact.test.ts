import test from "node:test";
import assert from "node:assert/strict";
import { config } from "dotenv";
import { randomUUID } from "node:crypto";
import { compareArticle, windows, difference, type Input } from "../lib/impact";
import { shift } from "../lib/traffic";
config({ path: ".env.local", quiet: true });
const url = "https://shop.example/blogs/style/guide",
  event = { day: "2025-03-01", publication: false, note: "Updated fit guide" },
  cutoff = "2025-05-01";
test("review periods exclude the edit day, isolate landing pages and separate citations from commerce", () => {
  assert.deepEqual(windows(event, 7), [
    { start: "2025-02-22", end: "2025-02-28" },
    { start: "2025-03-02", end: "2025-03-08" },
  ]);
  assert.equal(
    windows({ ...event, publication: true }, 7)[1].start,
    "2025-03-09",
  );
  const input: Input = { days: [], samples: [], csv: [] };
  for (let i = -7; i <= 7; i++) {
    const day = shift(event.day, i),
      clicks = i === 0 ? 100 : i > 0 ? 2 : 0;
    input.days.push(
      {
        day,
        kind: "overall",
        updatedAt: "",
        payload: {
          pages: [
            { url: url + "?utm_source=test", clicks, impressions: 10 },
            { url: url + "?variant=20", clicks: 40, impressions: 100 },
            {
              url: "https://other.example/blogs/style/guide",
              clicks: 70,
              impressions: 100,
            },
          ],
        },
      },
      {
        day,
        kind: "ga4",
        updatedAt: "",
        payload: {
          currency: i > 0 ? "EUR" : "USD",
          visits: [
            {
              url,
              medium: "referral",
              source: "chatgpt.com",
              sessions: 2,
              engaged: 1,
              events: 1,
              purchases: 1,
              revenue: 25,
            },
            {
              url,
              source: "gemini",
              medium: "cpc",
              sessions: 3,
              engaged: 1,
              events: 1,
              purchases: 1,
              revenue: 20,
            },
          ],
        },
      },
    );
  }
  const sample = {
    day: "2025-03-02",
    channel: "ChatGPT",
    source: "api",
    question: "test",
    result: "hit",
    links: [url, url + "#here"],
  };
  input.samples.push(
    sample,
    { ...sample, source: "manual", links: [url + "-other"] },
    { ...sample, result: "failed" },
  );
  const r = compareArticle(url, event, 7, input, cutoff);
  assert.equal(r.before.values.clicks, 0);
  assert.equal(difference(r, "clicks"), 14);
  assert.equal(difference(r, "ctr"), 20);
  assert.equal(r.after.values.aiClicks, undefined);
  assert.equal(r.after.values.aiSessions, 14);
  assert.equal(r.after.values.sessions, 35);
  assert.equal(r.after.values.revenue, 315);
  assert.equal(difference(r, "revenue"), undefined);
  assert.equal(r.after.valid, 2);
  assert.equal(r.after.excluded, 1);
  assert.equal(r.after.citations.length, 1);
  input.days[0].payload.pages = [];
  assert.equal(
    difference(compareArticle(url, event, 7, input, cutoff), "clicks"),
    undefined,
  );
  const short = compareArticle(url, event, 7, input, "2025-03-04");
  assert.equal(short.after.pending, true);
  assert.equal(short.after.values.clicks, 6);
  assert.equal(short.after.points[3].clicks, undefined);
});
test("exact CSV fallback never inflates daily data or a missing period", () => {
  const csv = windows(event, 7).map((w, i) => ({
    ...w,
    scope: "overall",
    rows: [{ url, clicks: i, impressions: 25 }],
  }));
  const input: Input = { days: [], samples: [], csv };
  const r = compareArticle(url, event, 7, input, cutoff);
  assert.equal(difference(r, "clicks"), 1);
  assert.equal(r.after.points[0].clicks, undefined);
  input.days.push({
    day: r.after.start,
    updatedAt: "",
    kind: "overall",
    payload: { pages: [{ url, clicks: 5, impressions: 10 }] },
  });
  const partial = compareArticle(url, event, 7, input, cutoff);
  assert.equal(partial.after.values.clicks, 5);
  assert.equal(difference(partial, "clicks"), undefined);
});
test("article identity, property, catalog changes and edit events stay within one store", async () => {
  const { db } = await import("../lib/server/db");
  const { review } = await import("../lib/server/impact");
  const userId = randomUUID(),
    id = randomUUID(),
    other = randomUUID(),
    owner = { id, userId },
    gid = "gid://shopify/Article/123",
    origin = "https://shop.example";
  await db.user.create({
    data: { id: userId, name: "QA", email: userId + "@example.test" },
  });
  try {
    for (const shopId of [id, other])
      await db.shop.create({
        data: {
          id: shopId,
          userId,
          name: "QA",
          domain: shopId + ".myshopify.com",
          storefront: origin,
          googleSite: origin + "/",
          pages: {
            create: {
              gid,
              url,
              kind: "博客文章",
              title: "Guide",
              publishedAt: "2025-01-01T00:00:00Z",
              aliases: [],
              availability: "已发布",
              metaTitle: "",
              metaDescription: "",
              textLength: 2,
              excerpt: "",
              sourceUpdatedAt: "2025-02-01",
            },
          },
        },
      });
    await db.story.create({
      data: { shopId: id, remoteId: gid, content: {}, status: "sent" },
    });
    for (const property of [origin + "|" + origin + "/", "other"])
      await db.trafficDay.create({
        data: {
          shopId: id,
          day: "2025-03-03",
          property,
          kind: "overall",
          payload: { pages: [{ url, clicks: 3, impressions: 10 }] },
        },
      });
    const b = { action: "mark", gid, day: event.day, note: event.note };
    await assert.rejects(review(owner, { ...b, gid: undefined }));
    const saved = await review(owner, b);
    assert.equal(saved.articles[0].fromStudio, true);
    assert.equal(saved.report?.after.values.clicks, 3);
    await assert.rejects(review(owner, b));
    await assert.rejects(review(owner, { ...b, day: "2024-12-31" }));
    await assert.rejects(
      review(
        { id: other, userId },
        {
          action: "remove",
          gid,
          eventId: saved.articles[0].changes[0].id,
        },
      ),
    );
    await assert.rejects(
      review({ id, userId: randomUUID() }, { action: "read" }),
    );
    await db.catalogPage.update({
      where: { shopId_gid: { shopId: id, gid } },
      data: { url: url + "-new", aliases: [url] },
    });
    const changed = await review(owner, { action: "read" });
    assert.equal(changed.articles[0].changes.length, 0);
    assert.equal(changed.report?.event.publication, true);
  } finally {
    await db.user.delete({ where: { id: userId } });
    await db.$disconnect();
  }
});
