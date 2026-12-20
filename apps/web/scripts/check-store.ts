// Explicit read-only Shopify smoke check. Never output shop identifiers, payloads or tokens.
import { config } from "dotenv";
import { domainOf } from "../lib/server/shops";
config({ path: ".env.local", quiet: true });
async function main() {
  const domain = domainOf(process.argv[2]);
  if (!domain) throw Error("specify a single myshopify.com domain");
  const { db } = await import("../lib/server/db");
  try {
    const shops = await db.shop.findMany({
      where: { domain, connectedAt: { not: null } },
      select: {
        id: true,
        userId: true,
        shopifyId: true,
        storefront: true,
        googleSite: true,
        analyticsProperty: true,
      },
    });
    const s = shops[0];
    if (shops.length !== 1 || !s.shopifyId || !s.storefront)
      throw Error("missing");
    const { fetchPages } = await import("../lib/server/catalog");
    const { accessFor } = await import("../lib/server/oauth");
    const { recent } = await import("../lib/traffic");
    const { insights } = await import("../lib/server/insights");
    const owner = { id: s.id, userId: s.userId };
    const { start, end } = recent();
    const cached = await db.catalogPage.count({
      where: { shopId: s.id, active: true },
    });
    const value = await insights(owner, start, end, 28, { action: "value" });
    const comp = await insights(owner, start, end, 28, {
      action: "competition",
    });
    if (!value || !comp) throw Error("scope");
    console.log({
      cached,
      localReports: true,
      gsc: !!s.googleSite,
      ga4: !!s.analyticsProperty,
    });
    const live = await fetchPages(
      domain,
      await accessFor(s.id, s.userId),
      s.shopifyId,
    );
    if (live.storefront !== s.storefront) throw Error("storefront");
    console.log({
      live: live.items.length,
      articles: live.items.filter((x) => x.kind === "博客文章").length,
      links: live.items.reduce((n, x) => n + (x.articleLinks?.length ?? 0), 0),
      matchesCount: cached === live.items.length,
    });
  } finally {
    await db.$disconnect();
  }
}
main().catch((error) => {
  const reason = error?.cause?.code || error?.message;
  console.error(
    "店铺只读检查未通过",
    [
      "missing",
      "scope",
      "storefront",
      "reconnect",
      "expired",
      "ENOTFOUND",
      "ETIMEDOUT",
      "ECONNRESET",
      "invalid item",
      "invalid article",
      "shop changed",
      "fetch failed",
      "Shopify HTTP 401",
      "Shopify HTTP 403",
      "Shopify unavailable",
    ].includes(reason)
      ? reason
      : "请核对连接与本机配置。",
  );
  process.exitCode = 1;
});
