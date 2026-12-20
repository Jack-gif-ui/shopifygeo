import { db } from "./db";
import {
  channels,
  markets,
  safeLink,
  type Board,
  type Monitor,
} from "../monitor";
import { configured, sample } from "./probe";
const day = 86400000;
const lease = 6 * 60000;
const allowance = () =>
  Math.max(
    0,
    Math.min(100, Math.floor(Number(process.env.AI_DAILY_LIMIT) || 0)),
  );
const permitted = (domain: string) =>
  (process.env.AI_MONITOR_SHOPS ?? "")
    .toLowerCase()
    .split(",")
    .map((x) => x.trim())
    .includes(domain);
type Shop = {
  domain: string;
  storefront: string | null;
  connectedAt: Date | null;
  shopifyId: string | null;
};
export function enabled(s: Shop) {
  return !!(
    s.connectedAt &&
    s.shopifyId &&
    s.storefront &&
    permitted(s.domain) &&
    allowance()
  );
}
export const allowed = (s: Shop, url: string) =>
  !!safeLink(url) &&
  new URL(url).host === new URL(s.storefront ?? "https://" + s.domain).host;
const usage = (list: Date[]) =>
  list.filter((d) => d.getTime() > Date.now() - day);
export async function board(id: string, userId: string): Promise<Board> {
  const shop = await db.shop.findFirstOrThrow({
    where: { id, userId },
    select: {
      domain: true,
      connectedAt: true,
      shopifyId: true,
      probeUsage: true,
      storefront: true,
      pages: {
        where: { active: true, url: { not: "" } },
        select: { title: true, url: true },
        orderBy: { title: "asc" },
      },
      watches: {
        orderBy: { createdAt: "desc" },
        include: {
          samples: {
            take: 100,
            orderBy: [{ capturedAt: "desc" }, { createdAt: "desc" }],
            omit: { watchId: true },
          },
        },
      },
    },
  });
  const used = usage(shop.probeUsage).length;
  return {
    enabled: enabled(shop),
    limit: allowance(),
    remaining: Math.max(0, allowance() - used),
    available: channels.filter(configured),
    host: shop.storefront ?? "https://" + shop.domain,
    pages: shop.pages.filter((p) => allowed(shop, p.url)),
    watches: shop.watches.map(
      ({
        shopId,
        createdAt,
        leaseUntil,
        scheduledFor,
        nextRun,
        samples,
        ...w
      }) => {
        const running = !!leaseUntil && leaseUntil.getTime() > Date.now();
        return {
          ...w,
          running,
          nextRun:
            scheduledFor &&
            scheduledFor.getTime() === shop.connectedAt?.getTime()
              ? (nextRun?.toISOString() ?? null)
              : null,
          samples: samples.map(({ createdAt, ...s }) => ({
            ...s,
            result:
              s.result === "pending" &&
              Date.now() - createdAt.getTime() >= lease
                ? "timeout"
                : s.result,
            capturedAt: s.capturedAt.toISOString(),
          })),
        };
      },
    ) as Monitor[],
  };
}

export async function runWatch(
  id: string,
  userId: string,
  watchId: string,
  scheduled = false,
) {
  const batch = await db.$transaction(async (tx) => {
    const now = new Date();
    const rows = await tx.$queryRaw<
      { id: string }[]
    >`SELECT "id" FROM "Shop" WHERE "id"=${id} AND "userId"=${userId} FOR UPDATE`;
    if (!rows.length) throw Error("missing");
    const w = await tx.watch.findFirstOrThrow({
      where: { id: watchId, shopId: id },
      include: {
        shop: {
          select: {
            domain: true,
            storefront: true,
            connectedAt: true,
            shopifyId: true,
            probeUsage: true,
          },
        },
      },
    });
    if (scheduled && (!w.nextRun || w.nextRun > now)) return null;
    if (w.leaseUntil && w.leaseUntil > now) throw Error("busy");
    if (
      !enabled(w.shop) ||
      !allowed(w.shop, w.target) ||
      !w.channels.every(configured) ||
      (scheduled && w.scheduledFor?.getTime() !== w.shop.connectedAt?.getTime())
    ) {
      if (!scheduled) throw Error("disabled");
      await tx.watch.update({
        where: { id: watchId },
        data: { nextRun: null, scheduledFor: null },
      });
      return null;
    }
    const used = usage(w.shop.probeUsage);
    if (used.length + w.channels.length > allowance()) {
      if (!scheduled) throw Error("limit");
      await tx.watch.update({
        where: { id: watchId },
        data: { nextRun: new Date(Date.now() + 3600000) },
      });
      return null;
    }
    const leaseUntil = new Date(Date.now() + lease);
    await tx.watch.update({
      where: { id: watchId },
      data: {
        leaseUntil,
        ...(scheduled ? { nextRun: new Date(Date.now() + day) } : {}),
      },
    });
    await tx.shop.update({
      where: { id, userId },
      data: { probeUsage: [...used, ...w.channels.map(() => now)] },
    });
    const pending = await tx.probe.createManyAndReturn({
      data: w.channels.map((channel) => ({
        watchId,
        channel,
        source: "api",
        answer: "",
        links: [],
        result: "pending",
      })),
      select: { id: true, channel: true },
    });
    return { w, pending, leaseUntil };
  });
  if (!batch) return;
  try {
    await Promise.allSettled(
      batch.pending.map(async (row) => {
        const result = await sample(batch.w, row.channel);
        await db.probe.updateMany({
          where: { id: row.id, watchId, result: "pending" },
          data: result,
        });
      }),
    );
  } finally {
    await db.$transaction([
      db.probe.updateMany({
        where: {
          id: { in: batch.pending.map((r) => r.id) },
          result: "pending",
        },
        data: { result: "failed" },
      }),
      db.watch.updateMany({
        where: { id: watchId, leaseUntil: batch.leaseUntil },
        data: { leaseUntil: null },
      }),
    ]);
  }
}
export async function tick() {
  if (!allowance() || !process.env.AI_MONITOR_SHOPS?.trim()) return;
  const now = new Date();
  const watches = await db.watch.findMany({
    where: {
      nextRun: { lte: now },
      OR: [{ leaseUntil: null }, { leaseUntil: { lt: now } }],
    },
    orderBy: { nextRun: "asc" },
    take: 4,
    select: { id: true, shopId: true, shop: { select: { userId: true } } },
  });
  for (const w of watches)
    await runWatch(w.shopId, w.shop.userId, w.id, true).catch(() =>
      console.warn("[monitor] scheduled run deferred"),
    );
}
