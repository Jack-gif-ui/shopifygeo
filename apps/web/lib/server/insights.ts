import { db } from "./db";
const shopifyIdentity = {
  storefront: true,
  connectedAt: true,
  catalogAt: true,
  shopifyId: true,
  googleBox: true,
  googleSite: true,
  analyticsProperty: true,
  researchDomains: true,
} as const;
import {
  budget,
  DataError,
  readJourney,
  valueBoard,
  type Item,
  type Budget,
  type Journey,
} from "../value";
import { type Competition } from "../competition";
import { shift, type Payload } from "../traffic";
import { safeLink } from "../monitor";

export type Owner = { id: string; userId: string };
type Op = {
  action: string;
  origin?: string;
  gid?: string;
  budget?: unknown;
  csv?: string;
  confirm?: boolean;
  version?: string;
};
export async function insights(
  where: Owner,
  start: string,
  end: string,
  days: number,
  b: Op,
) {
  const shop = await db.shop.findFirst({ where, select: shopifyIdentity });
  const origin = shop?.storefront;
  if (!shop || !shop.connectedAt || !origin) return null;
  const shopId = where.id;
  const scope = {
    ...where,
    ...shop,
    researchDomains: { equals: shop.researchDomains },
  };
  const current = async () =>
    !!(await db.shop.findFirst({ where: scope, select: { id: true } }));
  if (b.action === "competition") {
    const samples = await db.probe.findMany({
      where: {
        watch: { shopId, shop: { userId: where.userId } },
        capturedAt: { gte: new Date(start), lt: new Date(shift(end, 1)) },
      },
      orderBy: [{ capturedAt: "desc" }, { id: "asc" }],
      take: 5001,
      select: {
        capturedAt: true,
        channel: true,
        result: true,
        links: true,
        source: true,
        watch: { select: { target: true, question: true, market: true } },
      },
    });
    if (samples.length > 5000)
      throw new DataError("超过 5000 条回答，请缩短时间范围。");
    if (!(await current())) return null;
    const data: Competition = {
      origin,
      domains: shop.researchDomains,
      samples: samples
        .filter(
          (a) =>
            safeLink(a.watch.target) &&
            new URL(a.watch.target).origin === origin,
        )
        .map((a) => ({
          ...a.watch,
          day: a.capturedAt.toISOString().slice(0, 10),
          channel: a.channel,
          source: a.source,
          result: a.result,
          links: a.links.filter((u) => safeLink(u)),
        })),
    };
    return data;
  }
  const raw = await db.catalogPage.findMany({
    where: {
      shopId,
      active: true,
      url: { not: "" },
      ...(b.action === "cost" ? { kind: "博客文章" } : {}),
    },
    orderBy: { gid: "asc" },
    select: {
      gid: true,
      kind: true,
      url: true,
      title: true,
      articleLinks: b.action === "value",
    },
  });
  const items: Item[] = raw
    .filter((p) => safeLink(p.url) && new URL(p.url).origin === origin)
    .map(({ articleLinks, ...p }) => ({
      ...p,
      links: Array.isArray(articleLinks)
        ? articleLinks.filter((x): x is string => typeof x === "string")
        : undefined,
    }));
  const range = { origin, shopId, start, end };
  if (b.action !== "value") {
    if (b.origin !== origin) throw new DataError("店铺主域名已变更，请刷新。");
    const article = items.find((a) => a.gid === b.gid && a.kind === "博客文章");
    const cost = b.action === "cost" ? budget(b.budget) : null;
    const summary =
      b.action === "import" && typeof b.csv === "string"
        ? readJourney(b.csv, origin, items, start, end)
        : null;
    await db.$transaction(async (tx) => {
      const lock = await tx.$queryRaw<
        { id: string }[]
      >`SELECT id FROM "Shop" WHERE id=${shopId} AND "userId"=${where.userId} FOR UPDATE`;
      if (
        !lock.length ||
        !(await tx.shop.findFirst({ where: scope, select: { id: true } }))
      )
        throw new DataError("连接已变更，请刷新。");
      if (cost && article) {
        const key = { origin, shopId, gid: article.gid };
        await tx.articleInvestment.upsert({
          where: { shopId_origin_gid: key },
          create: { ...key, budget: cost },
          update: { budget: cost },
        });
      } else if (b.confirm === true && (summary || b.action === "clear")) {
        const key = { shopId_origin_start_end: range };
        const prev = await tx.journeyReport.findUnique({
          where: key,
          select: { updatedAt: true },
        });
        if ((prev?.updatedAt.toISOString() ?? "") !== b.version)
          throw new DataError("导入记录已变更，请刷新后重试。");
        if (summary)
          await tx.journeyReport.upsert({
            where: key,
            create: { ...range, summary },
            update: { summary },
          });
        else await tx.journeyReport.deleteMany({ where: range });
      } else throw new DataError("请核对本店文章与操作。");
    });
    return { ok: true };
  }
  const hasArticles = items.some((p) => p.kind === "博客文章");
  const [costs, report, records] = await Promise.all([
    db.articleInvestment.findMany({
      where: { shopId, origin },
      select: { gid: true, budget: true },
    }),
    db.journeyReport.findUnique({
      where: { shopId_origin_start_end: range },
      select: { summary: true, updatedAt: true },
    }),
    hasArticles && shop.googleBox && (shop.analyticsProperty || shop.googleSite)
      ? db.trafficDay.findMany({
          where: {
            shopId,
            day: { gte: start, lte: end },
            OR: [
              ...(shop.analyticsProperty
                ? [
                    {
                      kind: "ga4",
                      property: origin + "|" + shop.analyticsProperty,
                    },
                  ]
                : []),
              ...(shop.googleSite
                ? [
                    {
                      kind: "overall",
                      property: origin + "|" + shop.googleSite,
                    },
                  ]
                : []),
            ],
          },
          select: { day: true, kind: true, payload: true },
        })
      : [],
  ]);
  if (!(await current())) return null;
  return {
    ...valueBoard(
      origin,
      items,
      records.map((r) => ({
        day: r.day,
        kind: r.kind as "ga4" | "overall",
        payload: r.payload as Payload,
        updatedAt: "",
      })),
      days,
      costs.map((c) => ({ ...c, budget: c.budget as Budget })),
      (report?.summary ?? null) as Journey | null,
    ),
    version: report?.updatedAt.toISOString() ?? "",
  };
}
