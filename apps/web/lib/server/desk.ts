import { canonical } from "../monitor";
import { googleCallback, googleReady } from "./google";
import { db } from "./db";
import { previousPeriod, type Desk, type Report } from "../analysis";
export async function readDesk(
  id: string,
  userId: string,
  start?: string,
  end?: string,
  scope = "overall",
): Promise<Desk | null> {
  const shop = await db.shop.findFirst({
    where: { id, userId },
    select: {
      catalogAt: true,
      watches: {
        select: {
          question: true,
          samples: {
            take: 100,
            orderBy: [{ capturedAt: "desc" }, { createdAt: "desc" }],
            select: {
              result: true,
              links: true,
              channel: true,
              source: true,
              capturedAt: true,
            },
          },
        },
      },
      googleSite: true,
      googleAccount: true,
      pages: {
        orderBy: [{ active: "desc" }, { title: "asc" }, { gid: "asc" }],
        omit: { shopId: true, articleLinks: true },
      },
      observations: {
        orderBy: [{ day: "desc" }, { createdAt: "desc" }],
        omit: { shopId: true, createdAt: true },
      },
      reports: {
        select: { start: true, end: true, scope: true, source: true },
        orderBy: { updatedAt: "desc" },
      },
    },
  });
  if (!shop) return null;
  const pick =
    shop.reports.find(
      (r) => r.start === start && r.end === end && r.scope === scope,
    ) ?? shop.reports[0];
  const dates = pick && previousPeriod(pick);
  const previous = shop.reports.find(
    (r) =>
      r.start === dates?.start &&
      r.end === dates?.end &&
      r.source === pick.source &&
      r.scope === pick.scope,
  );
  const load = (period?: Omit<Report, "rows">) =>
    period
      ? db.searchReport.findFirst({
          where: { shopId: id, ...period, shop: { userId } },
          select: {
            start: true,
            end: true,
            scope: true,
            source: true,
            rows: true,
          },
        })
      : null;
  const [report, baseline] = await Promise.all([load(pick), load(previous)]);
  const known = new Set(
    shop.pages.filter((p) => p.active && p.url).map((p) => canonical(p.url)),
  );
  const citations: Desk["citations"] = {};
  for (const w of shop.watches)
    for (const s of w.samples) {
      for (const url of new Set(s.links.map(canonical))) {
        if (!known.has(url)) continue;
        (citations[url] ??= []).push({
          question: w.question,
          channel: s.channel,
          source: s.source,
          date: s.capturedAt.toISOString(),
        });
      }
    }
  for (const group of Object.values(citations))
    group.sort((a, b) => b.date.localeCompare(a.date));
  return {
    citations,
    google: {
      configured: googleReady(),
      unified: !!shop.googleAccount,
      site: shop.googleSite,
      callback: googleCallback,
    },
    at: shop.catalogAt?.toISOString() ?? null,
    pages: shop.pages,
    samples: shop.observations,
    periods: shop.reports,
    previous: baseline as Report | null,
    report: report as Report | null,
  };
}
