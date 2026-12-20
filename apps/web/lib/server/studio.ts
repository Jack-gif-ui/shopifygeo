import { createHash } from "node:crypto";
import { db } from "./db";
import { accessFor } from "./oauth";
import { shopEndpoint } from "../shopify";
import { readTraffic } from "./traffic";
import { recent } from "../traffic";
import { canWriteDraft, modelsFor } from "./writer";
import {
  readCopy,
  inspect,
  renderBody,
  type Profile,
  type Product,
  type Copy,
  type Idea,
  type StudioData,
} from "../studio";
type Owner = { id: string; userId: string };
export async function context(where: Owner) {
  const shop = await db.shop.findFirstOrThrow({
    where,
    select: {
      id: true,
      domain: true,
      name: true,
      connectedAt: true,
      shopifyId: true,
      storefront: true,
      scope: true,
      brandProfile: true,
      pages: {
        where: { active: true, kind: "商品" },
        select: { gid: true, title: true, excerpt: true, url: true },
        orderBy: { title: "asc" },
      },
      stories: {
        orderBy: { updatedAt: "desc" },
        select: {
          id: true,
          revision: true,
          status: true,
          content: true,
          updatedAt: true,
          remoteId: true,
          blogId: true,
          evidence: true,
        },
      },
    },
  });
  const products = shop.pages.filter((p) => {
    try {
      const u = new URL(p.url);
      return (
        u.protocol === "https:" &&
        u.origin === shop.storefront &&
        !u.username &&
        !u.password
      );
    } catch {
      return false;
    }
  });
  const profile = (shop.brandProfile as Profile | null) ?? {
    name: shop.name,
    audience: "English-speaking shoppers",
    voice: "Practical, concise and specific.",
    rules:
      "Use only verified product details. Do not invent product claims, price or availability.",
  };
  const write = canWriteDraft(shop);
  return {
    shop,
    products,
    profile,
    write,
    models: shop.connectedAt && shop.shopifyId ? modelsFor(shop.domain) : [],
  };
}
export async function studio(where: Owner): Promise<StudioData> {
  const { shop, products, profile, write, models } = await context(where);
  const { start, end } = recent();
  const [report, questions, tasks, usage] = await Promise.all([
    readTraffic(where, start, end),
    db.watch.findMany({
      where: { shopId: shop.id },
      select: {
        question: true,
        target: true,
        samples: {
          where: { result: { in: ["miss", "hit"] }, source: "api" },
          take: 1,
          orderBy: { capturedAt: "desc" },
          select: { result: true, channel: true },
        },
      },
      orderBy: { createdAt: "desc" },
      take: 60,
    }),
    db.contentTask.findMany({
      where: { shopId: shop.id, state: { not: "已完成" } },
      take: 15,
      orderBy: { updatedAt: "desc" },
      select: { title: true, url: true },
    }),
    db.generation.groupBy({
      by: ["model"],
      where: { shopId: shop.id },
      _sum: { input: true, output: true, cost: true },
      _count: { cost: true, _all: true },
    }),
  ]);
  const ideas: Idea[] = [];
  for (const p of report.pages) {
    if (!p.url) continue;
    const s = p.overall,
      g = p.ga4;
    const low = s && s.impressions >= 100 && s.clicks / s.impressions < 0.02;
    const noSales = g && g.sessions >= 20 && g.purchases === 0;
    if (low || noSales) {
      const keyword =
        p.title ||
        new URL(p.url).pathname.split("/").pop()?.replaceAll("-", " ") ||
        shop.name;
      ideas.push({
        intent: low ? "搜索优化" : "转化优化",
        keyword,
        title: "A buyer’s guide to " + keyword,
        reason:
          start +
          " 至 " +
          end +
          " · " +
          (low
            ? s!.impressions + " 次曝光，" + s!.clicks + " 次点击"
            : g!.sessions + " 次落地会话，未记录购买"),
        target: p.url,
      });
    }
  }
  for (const q of questions)
    if (q.samples[0]?.result === "miss")
      ideas.push({
        title: q.question,
        keyword: q.question,
        reason: q.samples[0].channel + " 最近一次有效自动采样未引用目标",
        intent: "引用机会",
        target: q.target,
      });
  for (const k of report.keywords
    .filter((q) => q.impressions >= 10)
    .sort((a, b) => b.impressions - a.impressions)
    .slice(0, 6))
    ideas.push({
      keyword: k.term,
      title: "What to know about " + k.term,
      reason:
        start +
        " 至 " +
        end +
        " · 搜索词曝光 " +
        k.impressions +
        " 次，点击 " +
        k.clicks +
        " 次",
      intent: "搜索选题",
    });
  for (const t of tasks)
    ideas.push({
      title: t.title,
      keyword: t.title,
      reason: "来自本店内容计划，请核对英文选题与关键词",
      intent: "已有任务",
      target: t.url,
    });
  for (const p of products.slice(0, 6))
    ideas.push({
      title: "How to choose " + p.title,
      keyword: p.title,
      intent: "商品指南",
      reason: "根据本店已同步商品推荐，未使用搜索量估算。",
      target: p.url,
    });
  return {
    ideas,
    profile,
    domain: shop.domain,
    products,
    write,
    models,
    unlinked: shop.pages.length - products.length,
    stories: shop.stories.map(
      ({ id, revision, status, content, updatedAt, remoteId, blogId }) => ({
        id,
        revision,
        status,
        content: content as Copy,
        updatedAt: updatedAt.toISOString(),
        remoteId,
        blogId,
      }),
    ),
    usage: usage.map((u) => ({
      model: u.model,
      input: u._sum.input ?? 0,
      output: u._sum.output ?? 0,
      cost: u._count.cost === u._count._all ? u._sum.cost : null,
    })),
  };
}
type Context = Awaited<ReturnType<typeof context>>;
function evidence(s: Context, p: Copy) {
  return createHash("sha256")
    .update(
      JSON.stringify([
        s.shop.shopifyId,
        s.shop.storefront,
        s.profile,
        p,
        p.products.map((id) => s.products.find((g) => g.gid === id)),
      ]),
    )
    .digest("hex");
}
async function admin(
  domain: string,
  token: string,
  query: string,
  variables: object,
) {
  const r = await fetch(shopEndpoint(domain), {
    method: "POST",
    redirect: "error",
    cache: "no-store",
    signal: AbortSignal.timeout(20000),
    headers: {
      "Content-Type": "application/json",
      "X-Shopify-Access-Token": token,
    },
    body: JSON.stringify({ query, variables }),
  });
  if (!r.ok) throw Error("shopify");
  const data = await r.json();
  if (data.errors?.length || !data.data) throw Error("shopify");
  return data.data;
}
export async function blogs(where: Owner, s: Context) {
  if (!s.write) throw Error("permission");
  const data = await admin(
    s.shop.domain,
    await accessFor(where.id, where.userId),
    "query StudioBlogs {shop{id} blogs(first:100){nodes{id title}}}",
    {},
  );
  if (data.shop.id !== s.shop.shopifyId) throw Error("shopify");
  return data.blogs.nodes as { id: string; title: string }[];
}
export function articleInput(
  p: Copy,
  products: Product[],
  profile: Profile,
  blogId: string,
) {
  return {
    blogId,
    title: p.title,
    author: { name: profile.name },
    isPublished: false,
    body: renderBody(p, products),
    metafields: [
      {
        namespace: "global",
        key: "title_tag",
        type: "single_line_text_field",
        value: p.seo,
      },
      {
        namespace: "global",
        key: "description_tag",
        type: "single_line_text_field",
        value: p.description,
      },
    ],
  };
}
export async function transition(
  where: Owner,
  s: Context,
  body: {
    storyId?: string;
    revision?: number;
    action: string;
    content?: unknown;
    blogId?: string;
  },
) {
  const { shop, products } = s;
  const item = shop.stories.find((x) => x.id === body.storyId);
  if (body.action === "save" && !body.storyId) {
    const saved = await db.story.create({
      data: { shopId: shop.id, content: readCopy(body.content) },
    });
    return saved.id;
  }
  if (
    !item ||
    item.revision !== body.revision ||
    !["draft", "review", "approved"].includes(item.status)
  )
    throw Error("conflict");
  const condition = {
    id: item.id,
    shopId: where.id,
    revision: item.revision,
    status: item.status,
    shop: { userId: where.userId },
  };
  const revision = { increment: 1 };
  if (body.action === "save") {
    await db.story.update({
      where: condition,
      data: {
        content: readCopy(body.content),
        revision,
        status: "draft",
        reviewedAt: null,
        evidence: null,
      },
    });
    return item.id;
  }
  const p = readCopy(item.content);
  const other = shop.stories
    .filter((d) => d.id !== item.id)
    .map((d) => d.content as Copy);
  if (inspect(p, products, other).errors.length) throw Error("quality");
  const proof = evidence(s, p);
  if (body.action === "review" && item.status === "draft") {
    await db.story.update({
      where: condition,
      data: { revision, status: "review", evidence: proof },
    });
    return item.id;
  }
  if (proof !== item.evidence) throw Error("changed");
  if (body.action === "approve" && item.status === "review") {
    await db.story.update({
      where: condition,
      data: { revision, status: "approved", reviewedAt: new Date() },
    });
    return item.id;
  }
  if (
    body.action !== "send" ||
    item.status !== "approved" ||
    !s.write ||
    typeof body.blogId !== "string" ||
    !/^gid:\/\/shopify\/Blog\/\d+$/.test(body.blogId)
  )
    throw Error("permission");
  const blogId = body.blogId;
  if (!(await blogs(where, s)).some((b) => b.id === blogId))
    throw Error("permission");
  const token = await accessFor(where.id, where.userId);
  const fresh = await context(where);
  if (!fresh.write || evidence(fresh, p) !== proof) throw Error("changed");
  const claimed = await db.story.updateMany({
    where: {
      ...condition,
      shop: {
        userId: where.userId,
        connectedAt: shop.connectedAt,
        shopifyId: shop.shopifyId,
      },
    },
    data: { revision, status: "sending", blogId },
  });
  if (!claimed.count) throw Error("conflict");
  let status = "uncertain",
    remoteId: string | null = null;
  try {
    const { articleCreate: r } = await admin(
      shop.domain,
      token,
      "mutation Draft($article:ArticleCreateInput!){articleCreate(article:$article){article{id isPublished} userErrors{field message}}}",
      { article: articleInput(p, products, s.profile, blogId) },
    );
    if (r?.article?.id && r.article.isPublished === false) {
      status = "sent";
      remoteId = r.article.id;
    } else if (r?.userErrors?.length && !r.article) status = "approved";
  } catch {
    /* Never retry ambiguous mutations. Check the remote draft first. */
  }
  await db.story.update({
    where: { id: item.id, status: "sending" },
    data: { remoteId, status, revision },
  });
  return item.id;
}
