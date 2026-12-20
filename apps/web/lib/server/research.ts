import { db } from "./db";
import { recent } from "../traffic";
import { readTraffic } from "./traffic";
import { safeLink } from "../monitor";
import {
  InputError,
  clean,
  hostOf,
  newTerm,
  domainsAfter,
  manual,
  type ResearchData,
  type Payload,
  type Term,
  type Snap,
} from "../research";

type Owner = { id: string; userId: string };
type Options = {
  domain: string;
  shopifyId: string | null;
  connectedAt: Date | null;
  serpUsage: Date[];
};
export function researchLimit(s: Omit<Options, "serpUsage">) {
  const enabled = !!(
    s.connectedAt &&
    s.shopifyId &&
    process.env.SERPAPI_KEY?.trim() &&
    process.env.SERP_RESEARCH_SHOPS?.toLowerCase()
      .split(",")
      .some((d) => d.trim() === s.domain)
  );
  const limit = enabled
    ? Math.min(
        100,
        Math.max(0, Math.floor(Number(process.env.SERP_DAILY_LIMIT) || 0)),
      )
    : 0;
  return limit;
}
function quota(s: Options) {
  const limit = researchLimit(s);
  const used = s.serpUsage.filter((at) => at.getTime() > Date.now() - 86400000);
  return { limit, remaining: Math.max(0, limit - used.length), used };
}
const fields = {
  domain: true,
  storefront: true,
  shopifyId: true,
  connectedAt: true,
  serpUsage: true,
  researchDomains: true,
} as const;
export async function research(where: Owner): Promise<ResearchData> {
  const { start, end } = recent();
  const [s, traffic, products] = await Promise.all([
    db.shop.findFirstOrThrow({
      where,
      select: {
        ...fields,
        researchTerms: {
          orderBy: { createdAt: "desc" },
          include: { snapshots: { orderBy: { capturedAt: "desc" } } },
        },
      },
    }),
    readTraffic(where, start, end),
    db.catalogPage.findMany({
      where: {
        shopId: where.id,
        shop: { userId: where.userId },
        active: true,
        kind: "商品",
      },
      select: { title: true },
      orderBy: { title: "asc" },
      take: 30,
    }),
  ]);
  const { limit, remaining } = quota(s);
  return {
    host: hostOf(s.storefront || s.domain),
    domains: s.researchDomains,
    limit,
    remaining,
    period: start + " – " + end,
    queries: traffic.keywords.filter(
      (q, i) =>
        i < 200 || s.researchTerms.some((t) => t.keyword === clean(q.term)),
    ),
    products: products.map((p) => p.title),
    terms: s.researchTerms.map((t) => ({
      id: t.id,
      keyword: t.keyword,
      market: t.market as Term["market"],
      device: t.device as Term["device"],
      history: t.snapshots.map((r) => ({
        ...(r.payload as unknown as Payload),
        at: r.capturedAt.toISOString(),
        source: r.source as Snap["source"],
      })),
    })),
  };
}
function entries(v: unknown): Record<string, unknown>[] {
  return Array.isArray(v) ? v.filter((r) => r && typeof r === "object") : [];
}
const text = (v: unknown, n = 300) =>
  typeof v === "string" ? v.replaceAll("\0", "").trim().slice(0, n) : "";
async function google(
  t: Pick<Term, "keyword" | "market" | "device">,
): Promise<Payload> {
  try {
    const params = new URLSearchParams({
      engine: "google",
      hl: "en",
      gl: t.market,
      device: t.device,
      q: t.keyword,
      api_key: process.env.SERPAPI_KEY!.trim(),
    });
    const res = await fetch("https://serpapi.com/search.json?" + params, {
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(18000),
    });
    if (!res.ok) throw Error();
    const data = await res.json();
    if (data.error || data.search_metadata?.status !== "Success") throw Error();
    const rows: Payload["rows"] = [];
    for (const item of entries(data.organic_results)) {
      const rank = Number(item.position),
        title = text(item.title),
        url = safeLink(item.link);
      if (
        Number.isInteger(rank) &&
        rank > 0 &&
        rank <= 10 &&
        title &&
        hostOf(url) &&
        !rows.some((r) => r.rank === rank)
      )
        rows.push({ rank, url, title, snippet: text(item.snippet, 450) });
    }
    if (!rows.length) throw Error();
    const list = (arr: unknown, key: string) =>
      [
        ...new Set(
          entries(arr)
            .map((r) => text(r[key], 180))
            .filter(Boolean),
        ),
      ].slice(0, 8);
    return {
      rows: rows.sort((a, b) => a.rank - b.rank),
      questions: list(data.related_questions, "question"),
      related: list(data.related_searches, "query"),
    };
  } catch {
    throw new InputError(
      "Google 采样失败或没有可用自然结果。已计入一次请求，保留原快照。",
    );
  }
}
const termFields = {
  id: true,
  market: true,
  device: true,
  keyword: true,
} as const;
export async function change(where: Owner, b: Record<string, unknown>) {
  const termId = typeof b.termId === "string" ? b.termId : "";
  const selected = {
    id: termId,
    shopId: where.id,
    shop: { userId: where.userId },
  };
  const lock = (tx: Pick<typeof db, "$queryRaw">) =>
    tx.$queryRaw`SELECT "id" FROM "Shop" WHERE "id"=${where.id} AND "userId"=${where.userId} FOR UPDATE`;
  if (b.action === "sample" || b.action === "import") {
    const source = b.action === "sample" ? "google" : "manual";
    const t = await db.researchTerm.findFirst({
      where: selected,
      select: termFields,
    });
    if (!t) throw new InputError("找不到本店关键词。");
    let payload: Payload;
    if (source === "google") {
      if (b.confirm !== true) throw new InputError("请确认付费查询。");
      await db.$transaction(async (tx) => {
        await lock(tx);
        const shop = await tx.shop.findFirstOrThrow({ where, select: fields });
        const { used, remaining } = quota(shop);
        if (!remaining)
          throw new InputError("本店未启用付费采样或已无可用额度。");
        await tx.shop.update({
          where,
          data: { serpUsage: [...used, new Date()] },
        });
      });
      payload = await google(t as Pick<Term, "keyword" | "device" | "market">);
    } else payload = manual(b.csv);
    await db.$transaction(async (tx) => {
      await lock(tx);
      if (
        !(await tx.researchTerm.findFirst({
          where: selected,
          select: { id: true },
        }))
      )
        throw new InputError("关键词已移除。");
      await tx.serpSnapshot.create({
        data: { termId, source, payload, capturedAt: new Date() },
      });
      const stale = await tx.serpSnapshot.findMany({
        where: { termId, source },
        select: { id: true },
        orderBy: { capturedAt: "desc" },
        skip: 6,
      });
      if (stale.length)
        await tx.serpSnapshot.deleteMany({
          where: { termId, id: { in: stale.map((r) => r.id) } },
        });
    });
    return termId;
  }
  return db.$transaction(async (tx) => {
    await lock(tx);
    const s = await tx.shop.findFirstOrThrow({ where, select: fields });
    if (b.action === "add") {
      const terms = await tx.researchTerm.findMany({
        where: { shopId: where.id },
        select: termFields,
      });
      const values = newTerm(b.keyword, b.market, b.device, terms);
      return (
        await tx.researchTerm.create({ data: { shopId: where.id, ...values } })
      ).id;
    }
    if (b.action === "drop") {
      if (!(await tx.researchTerm.deleteMany({ where: selected })).count)
        throw new InputError("找不到本店关键词。");
    } else if (b.action === "follow" || b.action === "unfollow") {
      const researchDomains = domainsAfter(
        hostOf(s.storefront || s.domain),
        s.researchDomains,
        b.domain,
        b.action === "unfollow",
      );
      await tx.shop.update({ where, data: { researchDomains } });
    } else throw new InputError("操作无效。");
    return "";
  });
}
