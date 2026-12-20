import { db } from "./db";
import { prepare, range, type Dates } from "../commerce";
import { trafficFields } from "./traffic";
import { googleReady } from "./google";
import type { Payload } from "../traffic";

export async function readCommerce(
  where: { id: string; userId: string },
  dates: Dates,
) {
  const s = await db.shop.findFirstOrThrow({ where, select: trafficFields });
  const { storefront: origin, analyticsProperty: property } = s;
  if (!origin || !s.connectedAt || !property || !s.googleBox) return null;
  const { from, end } = range(dates);
  const [catalog, records] = await Promise.all([
    db.catalogPage.findMany({
      where: { shopId: where.id, active: true },
      select: { url: true, kind: true, title: true },
    }),
    db.trafficDay.findMany({
      where: {
        shopId: where.id,
        kind: "ga4",
        property: origin + "|" + property,
        day: { gte: from, lte: end },
      },
      select: { day: true, payload: true },
    }),
  ]);
  const board = prepare(
    origin,
    dates,
    catalog,
    records.map((r) => ({ day: r.day, payload: r.payload as Payload })),
  );
  if (
    !(await db.shop.findFirst({
      where: { ...where, ...s },
      select: { id: true },
    }))
  )
    return null;
  return {
    origin,
    property,
    label: s.analyticsLabel,
    ready: googleReady(),
    board,
  };
}
