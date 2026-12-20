import {
  check,
  defaults,
  validateRules,
  weekEnd,
  weekly,
  type Digest,
} from "../operations";
import { InputError, type Term, type Payload, type Snap } from "../research";
import { shift, recent } from "../traffic";
import { db } from "./db";
import { collect } from "./suggestions";
import { json, reminders, inspectTask } from "./follow-up";

type Owner = { id: string; userId: string };
const fields = {
  pulseData: true,
  pulseNext: true,
  pulseRules: true,
  updatedAt: true,
  shopifyId: true,
  googleSite: true,
  analyticsProperty: true,
  googleBox: true,
  connectedAt: true,
  storefront: true,
  trafficNext: true,
  trafficStatus: true,
  refreshUntil: true,
} as const;
async function get(where: Owner) {
  return db.shop.findFirstOrThrow({ where, select: fields });
}
type Shop = Awaited<ReturnType<typeof get>>;
function scope(s: Shop) {
  return JSON.stringify([
    s.shopifyId,
    s.storefront,
    s.googleSite,
    s.analyticsProperty,
    !!s.googleBox,
  ]);
}
function read(s: Shop) {
  const d = s.pulseData as unknown as (Digest & { scope: string }) | null;
  if (!s.connectedAt || !s.storefront || !d?.at || d.scope !== scope(s))
    return null;
  return { at: d.at, incidents: d.incidents, weeks: d.weeks };
}
export async function refreshOperations(
  where: Owner,
  now = new Date(),
  s?: Shop,
) {
  const shop = s ?? (await get(where));
  const old = read(shop);
  const rules = validateRules(shop.pulseRules) ?? defaults;
  const data = await collect(where, 7, now, true, 30);
  if (!data) return null;
  const { input } = data;
  const end = weekEnd(input.dates.end);
  // Google totals are reported through T-3. Use the last fully elapsed Mon–Sun window.
  const weekInput =
    end === input.dates.end
      ? input
      : (
          await collect(
            where,
            7,
            new Date(shift(end, 3) + "T00:00:00Z"),
            true,
            17,
          )
        )?.input;
  if (!weekInput) throw new InputError("店铺已变更，请刷新。");
  const week = weekly(weekInput);
  const tracked = await db.researchTerm.findMany({
    where: { shopId: where.id, shop: { userId: where.userId } },
    include: { snapshots: { orderBy: { capturedAt: "desc" } } },
  });
  const terms: Term[] = tracked.map((t) => ({
    id: t.id,
    keyword: t.keyword,
    device: t.device as Term["device"],
    market: t.market as Term["market"],
    history: t.snapshots.map((s) => ({
      ...(s.payload as unknown as Payload),
      at: s.capturedAt.toISOString(),
      source: s.source as Snap["source"],
    })),
  }));
  const sync = shop.trafficStatus as {
    errors?: string[];
    ok?: string[];
  } | null;
  const bound =
    !!shop.googleBox && !!(shop.googleSite || shop.analyticsProperty);
  const latest: string[] = [];
  if (bound)
    for (const [kind, prop] of [
      ["overall", shop.googleSite],
      ["ga4", shop.analyticsProperty],
    ] as const) {
      if (!prop) continue;
      const row = await db.trafficDay.findFirst({
        where: {
          shopId: where.id,
          kind,
          property: input.origin + "|" + prop,
          day: { lte: recent(now).end },
        },
        orderBy: { day: "desc" },
        select: { day: true },
      });
      latest.push(row?.day ?? "");
    }
  const health = {
    bound,
    errors: sync?.errors,
    ok: sync?.ok,
    expired: !!shop.refreshUntil && shop.refreshUntil <= now,
    scheduled:
      !!shop.trafficNext &&
      (shop.trafficNext <= now ||
        latest.some(Boolean) ||
        !!sync?.errors?.length),
    last: latest.sort()[0],
  };
  const incidents = check(input, rules, old?.incidents ?? [], terms, health);
  const digest: Digest = {
    at: now.toISOString(),
    incidents,
    weeks: [week, ...(old?.weeks ?? []).filter((w) => w.end !== end)].slice(
      0,
      12,
    ),
  };
  const saved = await db.shop.updateMany({
    where: { ...where, updatedAt: shop.updatedAt },
    data: {
      pulseData: json({ ...digest, scope: scope(shop) }),
      pulseNext: new Date(shift(input.today, 1) + "T00:05:00Z"),
    },
  });
  if (!saved.count) {
    const fresh = read(await get(where));
    if (fresh && fresh.at !== old?.at) return fresh;
    throw new InputError("店铺数据已更新，请重试。");
  }
  return digest;
}
export async function tickOperations() {
  const now = new Date();
  const list = await db.shop.findMany({
    where: {
      connectedAt: { not: null },
      storefront: { not: null },
      OR: [{ pulseNext: null }, { pulseNext: { lte: now } }],
      AND: [{ OR: [{ trafficLease: null }, { trafficLease: { lt: now } }] }],
    },
    select: { id: true, userId: true, pulseNext: true },
    orderBy: { pulseNext: { sort: "asc", nulls: "first" } },
    take: 4,
  });
  for (const { id, userId, pulseNext } of list) {
    const who = { id, userId };
    const lease = new Date(+now + 600000);
    const acquired = await db.shop.updateMany({
      where: { ...who, pulseNext },
      data: { pulseNext: lease },
    });
    if (acquired.count)
      await refreshOperations(who, now).catch(() =>
        console.warn("[operations] check deferred"),
      );
  }
}
export async function operations(
  where: Owner,
  b: Record<string, unknown>,
  now = new Date(),
) {
  const s = await get(where);
  const rules = validateRules(s.pulseRules) ?? defaults;
  if (b.action === "settings") return rules;
  if (b.action === "configure") {
    const next = validateRules(b.rules);
    if (!next) throw new InputError("请检查阈值和通知选项。");
    await db.shop.update({
      where,
      data: { pulseRules: next, pulseNext: null },
      select: { id: true },
    });
    return next;
  }
  if (b.action === "reviews") return reminders(where, now);
  if (b.action === "detail" || b.action === "reviewed")
    return inspectTask(where, b.taskId, b.size, b.action === "reviewed", now);
  if (b.action !== "read" && b.action !== "refresh")
    throw new InputError("不支持的操作。");
  let digest = read(s);
  if (
    s.connectedAt &&
    s.storefront &&
    (b.action === "refresh" || !digest || !s.pulseNext || s.pulseNext <= now)
  )
    digest = await refreshOperations(where, now, s);
  const count = rules.review
    ? (await reminders(where, now)).reduce(
        (n, t) => n + t.checks.filter((c) => c.due && !c.done).length,
        0,
      )
    : 0;
  return { digest, rules, count };
}
