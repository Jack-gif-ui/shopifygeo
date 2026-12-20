import { db } from "./db";
import { connection, trafficFields } from "./traffic";
import { googleReady, googleJson, selectSite, sitesUrl } from "./google";
import { validDate } from "../analysis";
import { canonical, safeLink } from "../monitor";
import { InputError } from "../research";
import { recent, shift } from "../traffic";
import {
  analyse,
  groups,
  groupNames,
  supported,
  windows,
  type Slice,
  type Group,
  type Point,
} from "../gsc";

type Owner = { id: string; userId: string };
async function fetchSlice(
  site: string,
  origin: string,
  access: string,
  day: string,
  kind: Group,
) {
  const dimensions = ["page", "country", "device"];
  if (kind === "terms") dimensions.push("query");
  const payload: Point[] = [],
    seen = new Set<string>();
  const rowLimit = 25000;
  for (let startRow = 0; startRow < 50000; startRow += rowLimit) {
    const result = await googleJson(
      sitesUrl + "/" + encodeURIComponent(site) + "/searchAnalytics/query",
      {
        method: "POST",
        headers: {
          Authorization: "Bearer " + access,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          type: "web",
          scope: kind === "ai" ? "generativeAi" : "overall",
          aggregationType: "byPage",
          dimensions,
          startDate: day,
          endDate: day,
          dataState: "final",
          dimensionFilterGroups: [
            {
              filters: [
                {
                  dimension: "page",
                  operator: "includingRegex",
                  expression:
                    "^" + origin.replace(/[.*+?^$()|[\]\\]/g, "\\$&") + "/",
                },
              ],
            },
          ],
          rowLimit,
          startRow,
        }),
      },
    );
    if (
      !result ||
      typeof result !== "object" ||
      Array.isArray(result) ||
      (result.responseAggregationType &&
        result.responseAggregationType !== "byPage")
    )
      throw Error("shape");
    const rows = result.rows === undefined ? [] : result.rows;
    if (!Array.isArray(rows) || rows.length > rowLimit) throw Error("rows");
    for (const { keys, clicks, impressions, position } of rows) {
      if (
        !Array.isArray(keys) ||
        keys.length !== dimensions.length ||
        keys.some((k) => typeof k !== "string" || !k.trim()) ||
        seen.has(JSON.stringify(keys))
      )
        throw Error("keys");
      seen.add(JSON.stringify(keys));
      const [url, country, device, query] = keys,
        u = new URL(url);
      if (
        u.origin !== origin ||
        u.username ||
        u.password ||
        !url.startsWith(origin + "/") ||
        !/^[a-z]{3}$/i.test(country) ||
        !/^[a-z]+$/i.test(device) ||
        !Number.isSafeInteger(clicks) ||
        clicks < 0 ||
        !Number.isSafeInteger(impressions) ||
        impressions <= 0 ||
        (kind !== "ai" && (!Number.isFinite(position) || position <= 0))
      )
        throw Error("invalid");
      payload.push({
        url,
        country: country.toUpperCase(),
        device: device.toUpperCase(),
        clicks,
        impressions,
        ...(query ? { query } : {}),
        ...(kind !== "ai" ? { position } : {}),
      });
    }
    if (rows.length < rowLimit) break;
  }
  return { payload, limited: payload.length === 50000 };
}

export async function gsc(where: Owner, b: Record<string, unknown>) {
  const s = await db.shop.findFirstOrThrow({ where, select: trafficFields });
  const { storefront: origin, googleSite: site } = s;
  const max = recent().end,
    min = shift(max, -449);
  if (
    !origin ||
    !site ||
    !s.connectedAt ||
    !s.googleBox ||
    !selectSite(origin, [{ siteUrl: site, permissionLevel: "siteOwner" }])
  ) {
    if (b.action === "read") return { site: null, max };
    throw new InputError("请先连接本店的 Search Console 资源。");
  }
  const key = { shopId: where.id, property: origin + "|" + site };
  if (b.action === "read") {
    const { end = max, size = 14, country = "", device = "" } = b;
    if (
      !validDate(end) ||
      end > max ||
      end < min ||
      typeof size !== "number" ||
      ![7, 14, 28].includes(size) ||
      typeof country !== "string" ||
      !/^([A-Z]{3})?$/.test(country) ||
      typeof device !== "string" ||
      !/^[A-Z]{0,20}$/.test(device)
    )
      throw new InputError("请检查日期、国家及设备。");
    const filter = { end, size, country, device },
      { from } = windows(filter);
    if (from < min) throw new InputError("本期和上期须在最近 450 天内。");
    const metadata = await db.gscSlice.findMany({
      where: { ...key, day: { gte: from, lte: end } },
      select: { kind: true, day: true },
    });
    async function* slices(): AsyncGenerator<Slice> {
      for (const row of metadata) {
        const data = await db.gscSlice.findUnique({
          where: { shopId_property_day_kind: { ...key, ...row } },
          select: { limited: true, payload: true },
        });
        if (data)
          yield {
            ...row,
            kind: row.kind as Group,
            limited: data.limited,
            payload: data.payload as Point[],
          };
      }
    }
    const pages = await db.catalogPage.findMany({
      where: { shopId: where.id, active: true, url: { not: "" } },
      select: { url: true, title: true },
    });
    const board = await analyse(
      slices(),
      filter,
      new Map(
        pages
          .filter((p) => safeLink(p.url) && new URL(p.url).origin === origin)
          .map((p) => [canonical(p.url), p.title]),
      ),
    );
    if (
      !(await db.shop.findFirst({
        where: { ...where, ...s },
        select: { id: true },
      }))
    )
      throw new InputError("店铺连接已变化，请刷新。");
    return { site, max, min, filter, board, ready: googleReady() };
  }
  const day = b.day;
  if (
    b.action !== "sync" ||
    b.confirm !== true ||
    site !== b.site ||
    !validDate(day) ||
    day < min ||
    day > max ||
    !googleReady()
  )
    throw new InputError("请确认站点、回填日期及 Google 配置。");
  const lease = new Date(Date.now() + 15 * 60000);
  const lock = await db.shop.updateMany({
    where: {
      ...where,
      ...s,
      OR: [{ trafficLease: null }, { trafficLease: { lt: new Date() } }],
    },
    data: { trafficLease: lease },
  });
  if (!lock.count)
    throw new InputError("店铺正在同步或连接已变化，请稍后重试。");
  try {
    const existing = await db.gscSlice.findMany({
      where: { ...key, day },
      select: { kind: true },
    });
    const pending = groups.filter(
      (k) =>
        (k !== "ai" || b.skipAi !== true) &&
        supported(day, k) &&
        (b.force === true || !existing.some((e) => e.kind === k)),
    );
    if (!pending.length) return { skipped: true };
    const active = await connection(where);
    if (active.origin !== origin || active.s.googleSite !== site)
      throw new InputError("站点已更改，请重新加载。");
    const failures: string[] = [];
    for (const kind of pending) {
      const identity = { ...key, day, kind };
      let value;
      try {
        value = await fetchSlice(site, origin, active.access, day, kind);
      } catch {
        failures.push(groupNames[kind]);
        continue;
      }
      await db.$transaction(async (tx) => {
        await tx.shop.update({
          where: { ...where, ...active.s, trafficLease: lease },
          data: { trafficLease: lease },
          select: { id: true },
        });
        await tx.gscSlice.upsert({
          where: { shopId_property_day_kind: identity },
          create: { ...identity, ...value },
          update: value,
        });
      });
    }
    if (failures.length)
      throw new InputError(
        day +
          " " +
          failures.join("、") +
          "读取失败，已保留成功的明细。请检查授权和配额后重试。",
      );
    return { skipped: false };
  } finally {
    await db.shop.updateMany({
      where: { ...where, trafficLease: lease },
      data: { trafficLease: null },
    });
  }
}
