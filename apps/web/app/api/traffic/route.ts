import { readCommerce } from "@/lib/server/commerce";
import { guard } from "@/lib/server/auth";
import { db } from "@/lib/server/db";
import { disconnectGoogle, missing } from "@/lib/server/shops";
import { googleReady, startGoogle } from "@/lib/server/google";
import {
  trafficFields,
  resources,
  readTraffic,
  syncTraffic,
} from "@/lib/server/traffic";
import { recent, period, kinds, aiSearchStart } from "@/lib/traffic";
export async function POST(req: Request) {
  const auth = await guard(req);
  if (auth instanceof Response) return auth;
  const fail = (error: string, status = 400) =>
    Response.json({ error }, { status });
  const ok = (body: unknown) =>
    Response.json(body, { headers: { "Cache-Control": "no-store" } });
  if (Number(req.headers.get("content-length")) > 8192)
    return fail("请求过大。", 413);
  const body = await req.json().catch(() => null);
  if (typeof body?.id !== "string") return missing();
  const where = { id: body.id as string, userId: auth.user.id };
  const shop = await db.shop.findFirst({ where, select: trafficFields });
  if (!shop) return missing();
  const d = recent(),
    { action, start = d.start, end = d.end } = body;
  try {
    period(action === "commerce" ? end : start, end);
  } catch {
    return fail("请选择截至今天、连续 1 至 31 天的日期范围。");
  }
  try {
    if (action === "commerce") {
      const days = body.days ?? 14;
      if (![7, 14, 28].includes(days) || end < "2000-01-01")
        return fail("请检查周期与截止日。");
      return ok({ data: await readCommerce(where, { days, end }) });
    }
    if (action === "connect") {
      if (body.source !== "ga" && body.source !== "gsc")
        return fail("请选择 GSC 或 GA。");
      return ok({
        url: await startGoogle(
          where.id,
          where.userId,
          auth.session.id,
          body.source,
        ),
      });
    }
    if (action === "disconnect")
      await db.shop.update({ where, data: disconnectGoogle });
    else if (action === "schedule" && body.enabled === false)
      await db.shop.update({
        where,
        data: { trafficNext: null, trafficLease: null },
      });
    else if (action !== "read") {
      if (
        !shop.connectedAt ||
        !shop.storefront ||
        !shop.googleBox ||
        !googleReady()
      )
        return fail("请先完成 Shopify 和 Google 授权。");
      if (action === "options") return ok(await resources(where));
      if (
        action === "select" &&
        typeof body.site === "string" &&
        typeof body.property === "string"
      ) {
        await resources(where, { site: body.site, property: body.property });
      } else if (!shop.googleSite && !shop.analyticsProperty)
        return fail("请先选择数据资源。");
      else if (action === "fillGap") {
        const kind = kinds.find((k) => k === body.kind);
        const property =
          kind === "ga4" ? shop.analyticsProperty : shop.googleSite;
        if (
          !kind ||
          !property ||
          body.confirm !== true ||
          body.property !== property ||
          body.origin !== shop.storefront
        )
          return fail("请核对本店的数据源和资源后再补齐日报。");
        if (
          typeof body.from !== "string" ||
          typeof body.to !== "string" ||
          !body.from ||
          !body.to ||
          body.from < start ||
          body.to > end ||
          body.to > d.end ||
          (kind === "generativeAi" && body.from < aiSearchStart)
        )
          return fail("请选择报表范围内截至三天前的缺失日期。");
        try {
          period(body.from, body.to);
        } catch {
          return fail("缺失日期无效。");
        }
        const status = await syncTraffic(where, body.from, body.to, false, {
          property,
          origin: shop.storefront,
          gap: kind,
        });
        if (!status.ok.includes(kind))
          return fail(
            "未能补齐日报。请检查 Google 授权和资源权限后重试。已有数据保留。",
            502,
          );
      } else if (action === "schedule" && body.enabled === true)
        await db.shop.update({
          where: { ...where, ...shop },
          data: { trafficNext: new Date() },
        });
      else if (action === "commerceSync") {
        if (
          body.confirm !== true ||
          !shop.analyticsProperty ||
          shop.analyticsProperty !== body.property ||
          shop.storefront !== body.origin
        )
          return fail("请确认本店的 GA4 资源后再同步。");
        const status = await syncTraffic(where, start, end, false, {
          property: shop.analyticsProperty,
          origin: shop.storefront,
        });
        if (!status.ok.includes("ga4"))
          return fail(
            "GA4 读取失败，已保留原有日报。请检查授权及资源权限。",
            502,
          );
        return ok({ ok: true });
      } else if (action === "sync") await syncTraffic(where, start, end);
      else return fail("无效的操作。");
    }
    return ok(await readTraffic(where, start, end));
  } catch (e) {
    if (e instanceof Error && e.message === "changed")
      return fail("资源或日报已变更，请刷新核对结果。", 409);
    if (e instanceof Error && e.message === "busy")
      return fail("同步正在运行，请稍后刷新。", 409);
    return fail(
      "操作未完成。请检查 Google 授权、资源权限及 API 设置后重试。",
      502,
    );
  }
}
