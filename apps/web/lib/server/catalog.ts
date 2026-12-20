import { extract } from "./audit-html";
import { shopEndpoint } from "../shopify";
import { db } from "./db";
import { accessFor } from "./oauth";
import { setTimeout as sleep } from "node:timers/promises";
import type { PageData } from "../analysis";

const selections = {
  products:
    "description onlineStoreUrl status seo{ title description } featuredMedia { preview { image { altText } } }",
  collections: "description seo{ title description } image { altText }",
  articles:
    'body isPublished publishedAt blog{handle} image{altText} metaTitle:metafield(namespace:"global",key:"title_tag"){value} metaDescription:metafield(namespace:"global",key:"description_tag"){value}',
};
type Key = keyof typeof selections;
type Image = { altText: string | null };
type Item = {
  id: string;
  title: string;
  handle: string;
  updatedAt: string;
  description?: string;
  onlineStoreUrl?: string | null;
  status?: string;
  seo?: { title?: string; description?: string };
  image?: Image;
  featuredMedia?: { preview?: { image?: Image } };
  body?: string;
  blog?: { handle: string };
  isPublished?: boolean;
  publishedAt?: string | null;
  metaTitle?: { value: string };
  metaDescription?: { value: string };
};
type SyncedPage = PageData & { articleLinks?: string[] };
function toPage(k: Key, n: Item, origin: string): SyncedPage {
  if (!n.id || typeof n.title !== "string" || !n.handle || !n.updatedAt)
    throw Error("invalid item");
  let url = "",
    availability = "";
  if (k === "products") {
    if (n.onlineStoreUrl) {
      const u = new URL(n.onlineStoreUrl);
      if (u.protocol !== "https:" || u.username || u.password)
        throw Error("invalid URL");
      url = u.href;
    }
    availability = url
      ? "有店铺网址"
      : n.status === "DRAFT"
        ? "草稿"
        : n.status === "ARCHIVED"
          ? "已归档"
          : "无店铺网址";
  } else if (k === "collections") {
    url = new URL("/collections/" + n.handle, origin).href;
    availability = "推算网址";
  } else {
    if (!n.blog?.handle || typeof n.isPublished !== "boolean")
      throw Error("invalid article");
    if (n.isPublished)
      url = new URL("/blogs/" + n.blog.handle + "/" + n.handle, origin).href;
    availability = url ? "已发布 · 推算网址" : "未发布";
  }
  const content = (
    n.description ??
    n.body
      ?.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, " ")
      .replace(/<[^>]*>|&nbsp;/gi, " ") ??
    ""
  )
    .replace(/\s+/g, " ")
    .trim();
  const image = n.image ?? n.featuredMedia?.preview?.image;
  return {
    ...(k === "articles" && url && typeof n.body === "string"
      ? { articleLinks: extract(url, n.body).out }
      : {}),
    gid: n.id,
    kind: { products: "商品", articles: "博客文章", collections: "系列" }[k],
    url,
    availability,
    title: n.title,
    sourceUpdatedAt: n.updatedAt,
    publishedAt:
      k === "articles" && n.isPublished && n.publishedAt
        ? new Date(n.publishedAt).toISOString()
        : null,
    metaTitle: (n.seo?.title ?? n.metaTitle?.value ?? "").trim(),
    metaDescription: (
      n.seo?.description ??
      n.metaDescription?.value ??
      ""
    ).trim(),
    textLength: Array.from(content).length,
    excerpt: Array.from(content).slice(0, 220).join(""),
    imageAlt: image ? image.altText?.trim() || "" : null,
  };
}

async function fetchBatch(
  domain: string,
  token: string,
  k: Key,
  after: string | null,
) {
  const query =
    "query Directory($after:String){shop{id primaryDomain{url}} " +
    k +
    "(first:100,after:$after){pageInfo{hasNextPage endCursor} nodes{id title handle updatedAt " +
    selections[k] +
    "}}}";
  for (let attempt = 0; attempt < 4; attempt++) {
    const res = await fetch(shopEndpoint(domain), {
      method: "POST",
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(25000),
      headers: {
        "Content-Type": "application/json",
        "X-Shopify-Access-Token": token,
      },
      body: JSON.stringify({ query, variables: { after } }),
    });
    if (!res.ok && res.status !== 429 && res.status < 500)
      throw Error("Shopify HTTP " + res.status);
    const payload = res.ok ? await res.json() : null;
    if (
      !res.ok ||
      payload?.errors?.some(
        (e: { extensions?: { code: string } }) =>
          e.extensions?.code === "THROTTLED",
      )
    ) {
      await sleep(1000 * 2 ** attempt);
      continue;
    }
    if (payload?.errors?.length || !payload?.data?.[k])
      throw Error("Shopify query failed: " + k);
    return payload.data;
  }
  throw Error("Shopify unavailable");
}
export async function fetchPages(
  domain: string,
  token: string,
  shopifyId: string,
) {
  const items: SyncedPage[] = [],
    seen = new Set<string>();
  let storefront = "";
  for (const k of Object.keys(selections) as Key[]) {
    const cursors = new Set<string>();
    let after: string | null = null;
    while (true) {
      const data = await fetchBatch(domain, token, k, after);
      const origin = new URL(data.shop.primaryDomain.url).origin;
      if (
        data.shop.id !== shopifyId ||
        !origin.startsWith("https://") ||
        (storefront && origin !== storefront)
      )
        throw Error("shop changed");
      storefront = origin;
      const { nodes, pageInfo } = data[k];
      if (!Array.isArray(nodes) || typeof pageInfo?.hasNextPage !== "boolean")
        throw Error("incomplete page");
      for (const n of nodes) {
        const p = toPage(k, n, origin);
        if (seen.has(p.gid)) throw Error("duplicate resource");
        seen.add(p.gid);
        items.push(p);
      }
      if (!pageInfo.hasNextPage) break;
      if (
        !nodes.length ||
        !pageInfo.endCursor ||
        cursors.has(pageInfo.endCursor)
      )
        throw Error("invalid cursor");
      after = pageInfo.endCursor;
      cursors.add(pageInfo.endCursor);
    }
  }
  return { items, storefront };
}

export async function syncShop(id: string, userId: string) {
  const shop = await db.shop.findFirstOrThrow({
    where: { id, userId },
    select: {
      domain: true,
      connectedAt: true,
      shopifyId: true,
      catalogAt: true,
    },
  });
  if (!shop.connectedAt || !shop.shopifyId) throw Error("disconnected");
  const { items, storefront } = await fetchPages(
    shop.domain,
    await accessFor(id, userId),
    shop.shopifyId,
  );
  return db.$transaction(
    async (tx) => {
      const saved = await tx.shop.updateMany({
        where: {
          id,
          userId,
          connectedAt: shop.connectedAt,
          catalogAt: shop.catalogAt,
          shopifyId: shop.shopifyId,
        },
        data: { catalogAt: new Date(), storefront },
      });
      if (!saved.count) throw Error("connection or snapshot changed");
      const prior = await tx.catalogPage.findMany({
        where: { shopId: id },
        select: { gid: true, url: true, aliases: true, active: true },
      });
      const old = new Map(prior.map((p) => [p.gid, p]));
      const rows = items.map((p) => {
        const before = old.get(p.gid);
        const aliases = new Set(before?.aliases);
        if (before?.url) aliases.add(before.url);
        aliases.delete(p.url);
        old.delete(p.gid);
        return { ...p, aliases: [...aliases], shopId: id };
      });
      // Preserve missing resources for later reappearance and historical audit.
      await tx.catalogPage.updateMany({
        where: { shopId: id, active: true },
        data: { active: false },
      });
      for (let i = 0; i < rows.length; i += 500) {
        const data = rows.slice(i, i + 500);
        await tx.catalogPage.deleteMany({
          where: { shopId: id, gid: { in: data.map((p) => p.gid) } },
        });
        await tx.catalogPage.createMany({ data });
      }
      return {
        total: rows.length,
        removed: [...old.values()].filter((p) => p.active).length,
      };
    },
    { timeout: 60000 },
  );
}
