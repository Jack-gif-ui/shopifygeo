import { Prisma } from "@/generated/prisma/client";
import { db } from "./db";
import { canonical, safeLink } from "../monitor";
import {
  snapshot,
  compare,
  schedule,
  milestones,
  type Baseline,
} from "../follow-up";
import { shift, recent, type Day, type Payload, type Kind } from "../traffic";
import { InputError } from "../research";
type Owner = { id: string; userId: string };
const fields = {
  connectedAt: true,
  shopifyId: true,
  storefront: true,
  googleSite: true,
  analyticsProperty: true,
  googleBox: true,
} as const;
type Shop = {
  connectedAt: Date | null;
  shopifyId: string | null;
  storefront: string | null;
  googleSite: string | null;
  analyticsProperty: string | null;
  googleBox: string | null;
};
const scope = (s: Shop) =>
  JSON.stringify([
    s.storefront,
    s.shopifyId,
    s.googleSite,
    s.analyticsProperty,
    !!s.googleBox,
  ]);
export const json = (value: unknown): Prisma.InputJsonValue =>
  JSON.parse(JSON.stringify(value));
async function load(
  client: Prisma.TransactionClient,
  where: Owner,
  s: Shop,
  url: string,
  start: string,
  end: string,
) {
  const shop = { shopId: where.id, shop: { userId: where.userId } };
  const reports = await client.trafficDay.findMany({
    where: {
      ...shop,
      day: { gte: start, lte: end },
      OR: s.googleBox
        ? [
            ...(s.googleSite
              ? [
                  {
                    kind: "overall",
                    property: s.storefront + "|" + s.googleSite,
                  },
                ]
              : []),
            ...(s.analyticsProperty
              ? [
                  {
                    kind: "ga4",
                    property: s.storefront + "|" + s.analyticsProperty,
                  },
                ]
              : []),
          ]
        : [],
    },
    select: { kind: true, day: true, payload: true },
  });
  const probes = await client.probe.findMany({
    where: {
      watch: { ...shop, byDomain: false },
      capturedAt: { gte: new Date(start), lt: new Date(shift(end, 1)) },
      result: { in: ["hit", "miss"] },
    },
    select: {
      watch: { select: { target: true } },
      watchId: true,
      capturedAt: true,
      result: true,
      source: true,
      channel: true,
    },
  });
  const days: Day[] = reports.map((r) => ({
    ...r,
    kind: r.kind as Kind,
    payload: r.payload as Payload,
    updatedAt: "",
  }));
  const samples = probes
    .filter(
      (p) => safeLink(p.watch.target) && canonical(p.watch.target) === url,
    )
    .map((p) => ({
      day: p.capturedAt.toISOString().slice(0, 10),
      series: JSON.stringify([p.watchId, p.channel, p.source]),
      result: p.result,
    }));
  return { days, samples };
}
export async function baseline(
  client: Prisma.TransactionClient,
  where: Owner,
  task: { url: string; state: string },
  old: { followUp: Prisma.JsonValue; state: string; url: string } | null,
  now = new Date(),
) {
  if (task.state !== "已完成" || !safeLink(task.url)) return Prisma.DbNull;
  if (old?.state === "已完成" && old.url === task.url && old.followUp)
    return undefined;
  const shop = await client.shop.findFirstOrThrow({ where, select: fields });
  if (!shop.connectedAt || new URL(task.url).origin !== shop.storefront)
    return Prisma.DbNull;
  const url = canonical(task.url),
    end = recent(now).end;
  const { days, samples } = await load(
    client,
    where,
    shop,
    url,
    shift(end, -27),
    end,
  );
  const value: Baseline = {
    day: now.toISOString().slice(0, 10),
    url,
    scope: scope(shop),
    before: milestones.map((n) => snapshot(url, end, n, days, samples)),
    done: [],
  };
  return json(value);
}
export async function reminders(where: Owner, now = new Date()) {
  const today = now.toISOString().slice(0, 10);
  const tasks = await db.contentTask.findMany({
    where: {
      shopId: where.id,
      state: "已完成",
      shop: { userId: where.userId },
      followUp: { not: Prisma.DbNull },
    },
    select: { id: true, title: true, followUp: true },
    orderBy: { updatedAt: "desc" },
  });
  return tasks.map((t) => {
    const b = t.followUp as unknown as Baseline;
    return {
      id: t.id,
      title: t.title,
      url: b.url,
      day: b.day,
      checks: schedule(b, today),
    };
  });
}
export async function inspectTask(
  where: Owner,
  id: unknown,
  size: unknown,
  ack: boolean,
  now = new Date(),
) {
  if (
    typeof id !== "string" ||
    typeof size !== "number" ||
    !milestones.includes(size)
  )
    throw new InputError("请选择任务与复查周期。");
  const t = await db.contentTask.findFirst({
    where: {
      id,
      shopId: where.id,
      state: "已完成",
      shop: { userId: where.userId },
    },
    select: { shop: { select: fields }, followUp: true, updatedAt: true },
  });
  if (!t?.followUp || !t.shop.connectedAt)
    throw new InputError("请检查任务状态和店铺连接。");
  const b = t.followUp as unknown as Baseline;
  if (b.scope !== scope(t.shop))
    throw new InputError("店铺或数据源已改变，无法与原记录比较。");
  const at = milestones.indexOf(size),
    check = schedule(b, now.toISOString().slice(0, 10))[at];
  const before = b.before[at];
  const start = shift(b.day, 1);
  const current = check.complete
    ? await load(db, where, t.shop, b.url, start, check.day)
    : null;
  const after = current
    ? snapshot(b.url, check.day, size, current.days, current.samples)
    : null;
  if (ack && !check.complete)
    throw new InputError("请等观察期与报表延迟结束。");
  if (ack && !check.done) {
    const saved = await db.contentTask.updateMany({
      where: {
        id,
        shopId: where.id,
        updatedAt: t.updatedAt,
        shop: { ...t.shop, userId: where.userId },
      },
      data: { followUp: json({ ...b, done: [...b.done, size] }) },
    });
    if (!saved.count) throw new InputError("任务已变化，请刷新。");
    check.done = true;
  } else if (
    !(await db.shop.findFirst({
      where: { ...where, ...t.shop },
      select: { id: true },
    }))
  )
    throw new InputError("店铺已变化。");
  return {
    check,
    before: { ...before, series: undefined },
    after: after ? { ...after, series: undefined } : null,
    rows: after ? compare(before, after) : null,
  };
}
