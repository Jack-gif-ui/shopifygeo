import { guard } from "@/lib/server/auth";
import { db } from "@/lib/server/db";
import { missing } from "@/lib/server/shops";
import { channels, markets, evidence, safeLink } from "@/lib/monitor";
import { enabled, allowed, board, runWatch } from "@/lib/server/monitor";
import { configured } from "@/lib/server/probe";

export async function POST(req: Request) {
  const auth = await guard(req);
  if (auth instanceof Response) return auth;
  const fail = (error: string, status = 400) =>
    Response.json({ error }, { status });
  if (Number(req.headers.get("content-length")) > 256000)
    return fail("内容过长。", 413);
  const input = await req.json().catch(() => null);
  if (typeof input?.id !== "string") return missing();
  const { id, action, watchId } = input,
    userId = auth.user.id;
  const shop = await db.shop.findFirst({
    where: { id, userId },
    select: {
      domain: true,
      storefront: true,
      connectedAt: true,
      shopifyId: true,
    },
  });
  if (!shop) return missing();
  const response = async () =>
    Response.json(await board(id, userId), {
      headers: { "Cache-Control": "private,no-store" },
    });
  if (action === "read") return response();
  if (action === "create") {
    const { question, market, channels: list, byDomain } = input;
    if (
      typeof question !== "string" ||
      !question.trim() ||
      question.length > 500 ||
      typeof market !== "string" ||
      !Object.hasOwn(markets, market) ||
      typeof byDomain !== "boolean" ||
      !Array.isArray(list) ||
      !list.length ||
      list.length > 4 ||
      !list.every((c) => channels.includes(c)) ||
      new Set(list).size !== list.length
    )
      return fail("请检查问题、市场和监测平台。");
    const target = byDomain
      ? (shop.storefront ?? "https://" + shop.domain)
      : safeLink(input.target);
    if (!target || !allowed(shop, target))
      return fail("请使用当前店铺主域名下的完整网址。");
    await db.watch.create({
      data: {
        shopId: id,
        question: question.trim(),
        market,
        byDomain,
        target,
        channels: list,
      },
    });
    return response();
  }
  if (typeof watchId !== "string") return missing();
  const w = await db.watch.findFirst({
    where: { id: watchId, shopId: id, shop: { userId } },
  });
  if (!w) return missing();
  switch (action) {
    case "run":
      if (input.confirm !== true) return fail("请确认本次采样。");
      try {
        await runWatch(id, userId, watchId);
      } catch (e) {
        const code = e instanceof Error ? e.message : "";
        return fail(
          code === "busy"
            ? "本组正在采样，请稍后刷新。"
            : code === "limit"
              ? "剩余采样额度不足。"
              : code === "disabled"
                ? "请检查授权、店铺域名、服务凭证和每日上限。"
                : "无法启动采样，请刷新查看记录。",
          409,
        );
      }
      break;
    case "schedule": {
      const on = input.on;
      if (typeof on !== "boolean") return fail("请指定是否定时采样。");
      if (
        on &&
        (input.confirm !== true ||
          !enabled(shop) ||
          !w.channels.every(configured) ||
          !allowed(shop, w.target))
      )
        return fail("请先完成配置并确认定时采样。");
      await db.watch.update({
        where: { id: watchId, shopId: id },
        data: {
          nextRun: on ? new Date(Date.now() + 86400000) : null,
          scheduledFor: on ? shop.connectedAt : null,
        },
      });
      break;
    }
    case "remove": {
      const removed = await db.watch.deleteMany({
        where: {
          id: watchId,
          shopId: id,
          OR: [{ leaseUntil: null }, { leaseUntil: { lt: new Date() } }],
        },
      });
      if (!removed.count) return fail("正在采样，结束后可删除。", 409);
      break;
    }
    case "record": {
      const { answer, links, channel, capturedAt } = input;
      if (
        !w.channels.includes(channel) ||
        typeof answer !== "string" ||
        !answer.trim() ||
        answer.length > 30000 ||
        !Array.isArray(links) ||
        links.length > 100 ||
        links.some((l) => !safeLink(l)) ||
        typeof capturedAt !== "string" ||
        !Number.isFinite(Date.parse(capturedAt)) ||
        Date.parse(capturedAt) > Date.now() + 60000 ||
        (!links.length && input.noSources !== true)
      )
        return fail("请核对日期、回答和来源网址。无来源时请勾选确认。");
      const record = evidence(w, answer, links);
      await db.probe.create({
        data: {
          watchId,
          source: "manual",
          channel,
          capturedAt: new Date(capturedAt),
          ...record,
        },
      });
      break;
    }
    case "deleteManual": {
      if (
        typeof input.sampleId !== "string" ||
        !(
          await db.probe.deleteMany({
            where: { id: input.sampleId, watchId, source: "manual" },
          })
        ).count
      )
        return fail("记录不存在。", 404);
      break;
    }
    default:
      return fail("无效操作。");
  }
  return response();
}
