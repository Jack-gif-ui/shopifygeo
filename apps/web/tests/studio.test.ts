import { config } from "dotenv";
import { randomUUID, randomBytes } from "node:crypto";
import test from "node:test";
import assert from "node:assert/strict";
import { catalogFixture } from "./fixtures/catalog";
import { renderBody, inspect, readCopy } from "../lib/studio";
config({ path: ".env.local", quiet: true });
test("Catalog examples are grounded, editable and safe to render", () => {
  const { ideas, products } = catalogFixture();
  for (const i of ideas) {
    const copy = readCopy(i.example);
    assert.deepEqual(inspect(copy, products, []).errors, []);
    assert.ok(inspect(copy, products, [copy]).errors.length);
    assert.ok(inspect(copy, [], []).errors.length);
    assert.ok(
      inspect({ ...copy, body: copy.body + " 2mm" }, products, []).errors
        .length,
    );
    assert.ok(
      inspect({ ...copy, body: copy.body + " solid gold $129" }, products, [])
        .errors.length,
    );
    const html = renderBody(
      { ...copy, body: "<img src=x onerror=alert(1)>**Chain**" },
      products,
    );
    assert.ok(
      html.includes("&lt;img") &&
        !html.includes("<img") &&
        html.includes("<strong>Chain</strong>"),
    );
  }
});
test("shop drafts require current evidence, opt-in, review and a single atomic delivery", async (t) => {
  process.env.SHOPIFY_TOKEN_KEY = randomBytes(32).toString("hex");
  const { db } = await import("../lib/server/db");
  const { seal } = await import("../lib/server/oauth");
  const { context, studio, transition } = await import("../lib/server/studio");
  const { generate } = await import("../lib/server/writer");
  const userId = randomUUID(),
    id = randomUUID(),
    domain = id + ".myshopify.com",
    where = { id, userId },
    shopifyId = "gid://shopify/Shop/42",
    blogId = "gid://shopify/Blog/12";
  const d = catalogFixture(),
    content = readCopy(d.ideas[0].example);
  const profile = d.profile;
  let creates = 0;
  process.env.STUDIO_AI_SHOPS = domain;
  process.env.OPENAI_API_KEY = "qa";
  process.env.OPENAI_MODEL = "test";
  process.env.OPENAI_INPUT_USD_PER_M = "1";
  process.env.OPENAI_OUTPUT_USD_PER_M = "2";
  process.env.GEMINI_API_KEY = "qa";
  process.env.GEMINI_MODEL = "test";
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    const req = JSON.parse(String(init.body));
    if (url.includes("api.openai.com"))
      return Response.json({
        output: [
          {
            type: "message",
            content: [{ type: "output_text", text: JSON.stringify(content) }],
          },
        ],
        usage: { input_tokens: 200, output_tokens: 500 },
      });
    if (url.includes("generativelanguage"))
      return Response.json({
        candidates: [
          { content: { parts: [{ text: JSON.stringify(content) }] } },
        ],
        usageMetadata: { promptTokenCount: 20, totalTokenCount: 50 },
      });
    assert.equal(new URL(url).hostname, domain);
    if (req.query.includes("StudioBlogs"))
      return Response.json({
        data: {
          shop: { id: shopifyId },
          blogs: { nodes: [{ id: blogId, title: "News" }] },
        },
      });
    creates++;
    assert.equal(req.variables.article.isPublished, false);
    assert.equal(req.variables.article.blogId, blogId);
    assert.match(req.variables.article.body, /Explore the pieces/);
    assert.ok(req.variables.article.body.includes(domain));
    return Response.json({
      data: {
        articleCreate: {
          article: { id: "gid://shopify/Article/3", isPublished: false },
          userErrors: [],
        },
      },
    });
  });
  await db.user.create({
    data: { name: "QA", id: userId, email: userId + "@example.test" },
  });
  try {
    await db.shop.create({
      data: {
        ...where,
        domain,
        shopifyId,
        name: "QA",
        storefront: "https://" + domain,
        connectedAt: new Date(),
        scope: "read_products,write_content",
        tokenBox: seal(id, { access: "test", refresh: "test" }),
        expiresAt: new Date(Date.now() + 1e6),
        refreshUntil: new Date(Date.now() + 2e6),
        pages: {
          create: d.products.map((g) => ({
            ...g,
            url: "https://" + domain + "/products/" + g.gid,
            kind: "商品",
            availability: "有店铺网址",
            metaTitle: "",
            metaDescription: "",
            textLength: 0,
            aliases: [],
            sourceUpdatedAt: "2026-01-01",
          })),
        },
      },
    });
    await assert.rejects(studio({ id, userId: "other" }));
    const first = await studio(where);
    assert.equal(first.write, false);
    assert.equal(first.ideas.length, 3);
    assert.equal(first.stories.length, 0);
    assert.ok(!JSON.stringify(first).includes("tokenBox"));
    for (const m of first.models) {
      const draft = await generate(
        id,
        domain,
        m,
        "write",
        content,
        profile,
        first.products,
      );
      assert.equal(draft.title, content.title);
    }
    const stats = (await studio(where)).usage;
    assert.equal(stats.length, 2);
    assert.equal(stats.find((u) => u.model.startsWith("OPENAI"))!.cost, 0.0012);
    await assert.rejects(
      generate(id, domain, "OTHER", "write", content, profile, first.products),
    );
    const storyId = await transition(where, await context(where), {
      action: "save",
      content,
    });
    const step = async (action: string, revision: number) =>
      transition(where, await context(where), {
        action,
        storyId,
        revision,
        blogId,
        content,
      });
    await assert.rejects(step("send", 1));
    await step("review", 1);
    await assert.rejects(step("save", 1));
    await db.shop.update({ where, data: { brandProfile: profile } });
    await assert.rejects(step("approve", 2), /changed/);
    await step("save", 2);
    await step("review", 3);
    await step("approve", 4);
    await assert.rejects(step("send", 5), /permission/);
    process.env.SHOPIFY_DRAFT_SHOPS = domain;
    const sent = await Promise.allSettled([step("send", 5), step("send", 5)]);
    assert.equal(sent.filter((s) => s.status === "fulfilled").length, 1);
    assert.equal(creates, 1);
    assert.equal((await studio(where)).stories[0].status, "sent");
    await assert.rejects(step("send", 7));
  } finally {
    await db.user.delete({ where: { id: userId } });
    await db.$disconnect();
  }
});
