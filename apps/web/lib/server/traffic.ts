import { db } from "./db";
import {
  googleCallback,
  googleReady,
  refreshGoogle,
  grants,
  grantStatus,
  rotateGrant,
} from "./google";
import { gaDays, options, searchDays } from "./traffic-google";
import {
  aggregate,
  aiSearchStart,
  kinds,
  period,
  recent,
  shift,
  type Kind,
  type Payload,
  type Day,
} from "../traffic";
import { seal } from "./oauth";

type Owner = { id: string; userId: string };
export const trafficFields = {
  connectedAt: true,
  storefront: true,
  googleSite: true,
  analyticsProperty: true,
  analyticsLabel: true,
  googleBox: true,
  googleAccount: true,
} as const;
async function openConnection(where: Owner) {
  const s = await db.shop.findFirstOrThrow({ where, select: trafficFields });
  if (!s.googleBox || !s.storefront || !s.connectedAt)
    throw Error("connection");
  // Refresh each distinct grant once per operation. Updates guard against
  // authorizations or resource changes made while requests are in flight.
  const cache = new Map<string, string>();
  async function access(source: "gsc" | "ga") {
    const previous = grants(s)[source];
    if (!previous) throw Error("connection");
    const cached = cache.get(previous);
    if (cached) return cached;
    const token = await refreshGoogle(where.id, previous);
    if (token.refresh_token) {
      const fresh = seal("gsc:" + where.id, {
        access: "",
        refresh: token.refresh_token,
      });
      const box = rotateGrant(s, previous, fresh);
      await db.shop.update({
        where: { ...where, ...s },
        data: { googleBox: box },
      });
      s.googleBox = box;
    }
    cache.set(grants(s)[source], token.access_token);
    return token.access_token as string;
  }
  return { s, access, origin: s.storefront };
}
export async function connection(where: Owner) {
  const { s, access, origin } = await openConnection(where);
  return { s, origin, access: await access("gsc") };
}
export async function resources(
  where: Owner,
  pick?: { site: string; property: string },
) {
  const { s, access, origin } = await openConnection(where);
  const granted = grantStatus(s);
  const search = granted.gsc
    ? await access("gsc").catch(() => null)
    : undefined;
  const analytics = granted.ga
    ? await access("ga").catch(() => null)
    : undefined;
  const list = await options(search, origin, analytics);
  if (pick) {
    const site = list.search?.find((o) => o.value === pick.site),
      ga = list.ga?.find((o) => o.value === pick.property);
    if (
      (list.search === null && s.googleSite) ||
      (list.ga === null && s.analyticsProperty) ||
      (pick.site && !site) ||
      (pick.property && !ga) ||
      (!site && !ga)
    )
      throw Error("selection");
    await db.shop.update({
      where: { ...where, ...s },
      data: {
        googleSite: site?.value ?? null,
        analyticsProperty: ga?.value ?? null,
        analyticsLabel: ga?.label ?? null,
        trafficNext: null,
        trafficStatus: {},
        pulseData: {},
        pulseNext: null,
        trafficLease: null,
      },
    });
  }
  return list;
}
type SyncStatus = {
  at: string;
  start: string;
  end: string;
  errors: string[];
  ok: string[];
};
const key = (origin: string, resource: string) => origin + "|" + resource;
export async function syncTraffic(
  where: Owner,
  start: string,
  end: string,
  scheduled = false,
  target?: { property: string; origin: string; gap?: Kind },
) {
  const days = period(start, end);
  const selected = target && (target.gap ?? "ga4");
  const field = selected === "ga4" ? "analyticsProperty" : "googleSite";
  if (target?.gap === "generativeAi" && start < aiSearchStart)
    throw Error("dates");
  const now = new Date(),
    lease = new Date(+now + 15 * 60_000);
  const lock = await db.shop.updateMany({
    where: {
      ...where,
      connectedAt: { not: null },
      googleBox: { not: null },
      ...(scheduled ? { trafficNext: { lte: now } } : {}),
      ...(target
        ? { [field]: target.property, storefront: target.origin }
        : {}),
      OR: [{ trafficLease: null }, { trafficLease: { lt: now } }],
    },
    data: { trafficLease: lease },
  });
  if (!lock.count) throw Error("busy");
  const status: SyncStatus = {
    at: now.toISOString(),
    start,
    end,
    errors: [],
    ok: [],
  };
  try {
    // A stale repair request must not replace days already synced by another worker.
    if (target?.gap) {
      const present = await db.trafficDay.count({
        where: {
          shopId: where.id,
          kind: target.gap,
          property: key(target.origin, target.property),
          day: { in: days },
        },
      });
      if (present) throw Error("changed");
    }
    const { s, access, origin } = await openConnection(where);
    if (target && (origin !== target.origin || s[field] !== target.property))
      throw Error("changed");
    for (const kind of kinds) {
      if (selected && kind !== selected) continue;
      const resource = kind === "ga4" ? s.analyticsProperty : s.googleSite;
      if (!resource) continue;
      const dates = days.filter(
        (d) => kind !== "generativeAi" || d >= aiSearchStart,
      );
      if (!dates.length) continue;
      try {
        const reports =
          kind === "ga4"
            ? await gaDays(await access("ga"), resource, origin, dates)
            : await searchDays(
                await access("gsc"),
                resource,
                origin,
                kind,
                dates,
              );
        const property = key(origin, resource),
          shopId = where.id;
        await db.$transaction(async (tx) => {
          await tx.shop.update({
            where: { ...where, ...s, trafficLease: lease },
            data: { trafficLease: lease },
            select: { id: true },
          });
          if (!target?.gap)
            await tx.trafficDay.deleteMany({
              where: { shopId, kind, property, day: { in: dates } },
            });
          await tx.trafficDay.createMany({
            skipDuplicates: !!target?.gap,
            data: Array.from(reports, ([day, payload]) => ({
              shopId,
              day,
              property,
              kind,
              payload,
            })),
          });
        });
        status.ok.push(kind);
      } catch {
        status.errors.push(kind);
      }
    }
  } catch (error) {
    if (error instanceof Error && error.message === "changed") throw error;
    status.errors.push("auth");
  } finally {
    await db.shop.updateMany({
      where: {
        ...where,
        trafficLease: lease,
        ...(scheduled ? { trafficNext: { not: null } } : {}),
      },
      data: {
        trafficLease: null,
        // A single gap repair does not supersede the last regular sync status.
        ...(target?.gap ? {} : { trafficStatus: status }),
        pulseNext: null,
        ...(scheduled
          ? {
              trafficNext: new Date(
                +now + (status.errors.length ? 3600000 : 86400000),
              ),
            }
          : {}),
      },
    });
  }
  return status;
}
export async function tickTraffic() {
  if (!googleReady()) return;
  const now = new Date();
  const shops = await db.shop.findMany({
    where: {
      trafficNext: { lte: now },
      connectedAt: { not: null },
      googleBox: { not: null },
      OR: [{ trafficLease: null }, { trafficLease: { lt: now } }],
    },
    orderBy: { trafficNext: "asc" },
    select: { id: true, userId: true },
    take: 5,
  });
  const { start, end } = recent(now, 7);
  for (const shop of shops)
    await syncTraffic(shop, start, end, true).catch(() => {});
}
export async function readTraffic(where: Owner, start: string, end: string) {
  const dates = period(start, end);
  const s = await db.shop.findFirstOrThrow({
    where,
    select: {
      ...trafficFields,
      trafficNext: true,
      trafficLease: true,
      trafficStatus: true,
    },
  });
  const origin = s.storefront ?? "";
  const [catalog, records, samples, snapshots] = await Promise.all([
    db.catalogPage.findMany({
      where: {
        shopId: where.id,
        shop: { userId: where.userId },
        active: true,
        url: { not: "" },
      },
      select: { url: true, title: true },
    }),
    db.trafficDay.findMany({
      where: {
        shopId: where.id,
        shop: { userId: where.userId },
        day: { in: dates },
        OR: [
          ...(s.googleSite
            ? [
                {
                  kind: { in: ["overall", "generativeAi"] },
                  property: key(origin, s.googleSite),
                },
              ]
            : []),
          ...(s.analyticsProperty
            ? [{ kind: "ga4", property: key(origin, s.analyticsProperty) }]
            : []),
        ],
      },
      orderBy: { day: "desc" },
      select: { day: true, kind: true, payload: true, updatedAt: true },
    }),
    db.probe.findMany({
      where: {
        watch: { shopId: where.id, shop: { userId: where.userId } },
        capturedAt: { gte: new Date(start), lt: new Date(shift(end, 1)) },
        result: { in: ["hit", "miss"] },
      },
      select: { result: true, source: true, links: true },
    }),
    db.searchReport.findMany({
      where: {
        shopId: where.id,
        shop: { userId: where.userId },
        start,
        end,
        source: "GSC CSV",
      },
      select: { scope: true, rows: true },
    }),
  ]);
  const days: Day[] = records.map((r) => ({
    ...r,
    kind: r.kind as Kind,
    payload: r.payload as Payload,
    updatedAt: r.updatedAt.toISOString(),
  }));
  const csv: string[] = [];
  for (const r of snapshots) {
    if (
      days.some((d) => d.kind === r.scope) ||
      !Array.isArray(r.rows) ||
      !["overall", "generativeAi"].includes(r.scope)
    )
      continue;
    const pages = (
      r.rows as { url: string; clicks: number; impressions: number }[]
    ).filter((p) => new URL(p.url).origin === origin);
    if (!pages.length) continue;
    days.push({
      kind: r.scope as Kind,
      day: "CSV",
      payload: { pages },
      updatedAt: "",
    });
    csv.push(r.scope);
  }
  const report = aggregate(origin, catalog, days, samples);
  return {
    start,
    end,
    dates,
    origin,
    configured: googleReady(),
    callback: googleCallback,
    shopify: !!s.connectedAt,
    authorized: !!s.googleBox,
    grants: grantStatus(s),
    account: s.googleAccount,
    site: s.googleSite,
    property: s.analyticsProperty,
    label: s.analyticsLabel,
    next: s.trafficNext?.toISOString(),
    running: !!s.trafficLease && s.trafficLease > new Date(),
    status: s.trafficStatus as SyncStatus | null,
    csv,
    ...report,
  };
}
export type TrafficReport = Awaited<ReturnType<typeof readTraffic>>;
