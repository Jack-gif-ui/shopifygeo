import { startGoogle, syncGoogle } from "@/lib/server/google";
import { guard } from "@/lib/server/auth";
import { disconnectGoogle, missing } from "@/lib/server/shops";
import { db } from "@/lib/server/db";
import { syncShop } from "@/lib/server/catalog";
import { readDesk } from "@/lib/server/desk";
import { engines, validDate } from "@/lib/analysis";
import { parseGsc } from "@/lib/csv";

export async function POST(req: Request) {
  const auth = await guard(req);
  if (auth instanceof Response) return auth;
  const userId = auth.user.id;
  const fail = (error: string, status = 400) =>
    Response.json({ error }, { status });
  if (Number(req.headers.get("content-length")) > 7 * 1024 * 1024)
    return fail("文件过大。", 413);
  const data = await req.json().catch(() => null);
  if (typeof data?.id !== "string") return missing();
  const { id, action, gid, start, end } = data;
  const shop = await db.shop.findFirst({
    where: { id, userId },
    select: {
      connectedAt: true,
      storefront: true,
      domain: true,
      googleAccount: true,
    },
  });
  if (!shop) return missing();
  const scope = data.scope ?? "overall";
  if (scope !== "generativeAi" && scope !== "overall")
    return fail("未知搜索范围。");
  let selected = start,
    last = end;
  switch (action) {
    case "read":
      break;
    case "googleConnect": {
      try {
        return Response.json(
          {
            url: await startGoogle(
              id,
              userId,
              auth.session.id,
              !!shop.googleAccount,
            ),
          },
          { headers: { "Cache-Control": "no-store" } },
        );
      } catch {
        return fail("请先连接 Shopify，并在服务端配置 Google OAuth。");
      }
    }
    case "googleDisconnect": {
      await db.shop.update({
        where: { id, userId },
        data: disconnectGoogle,
      });
      break;
    }
    case "sync": {
      if (!shop.connectedAt) return fail("请先授权 Shopify。", 409);
      try {
        await syncShop(id, userId);
      } catch (e) {
        return fail(
          e instanceof Error && e.message === "reconnect"
            ? "请重新授权 Shopify。"
            : "同步未完成，请检查网络和 Shopify 读取权限后重试。原有目录保留。",
          502,
        );
      }
      break;
    }
    case "record": {
      const { engine, question, day, proof, url, cited } = data;
      if (
        typeof gid !== "string" ||
        !engines.includes(engine) ||
        !validDate(day) ||
        typeof cited !== "boolean" ||
        typeof question !== "string" ||
        !question.trim() ||
        question.length > 500 ||
        typeof proof !== "string" ||
        !proof.trim() ||
        proof.length > 2000 ||
        typeof url !== "string" ||
        !url
      )
        return fail("请填写提问、日期和回答证据。");
      const page = await db.catalogPage.findFirst({
        where: { gid, shopId: id, active: true, url, shop: { userId } },
      });
      if (!page) return fail("页面或网址已变化，请重新核对。", 409);
      await db.observation.create({
        data: {
          shopId: id,
          gid,
          engine,
          question: question.trim(),
          day,
          proof: proof.trim(),
          url,
          cited,
        },
      });
      break;
    }
    case "removeSample": {
      if (
        typeof data.sampleId !== "string" ||
        !(
          await db.observation.deleteMany({
            where: { id: data.sampleId, shopId: id, shop: { userId } },
          })
        ).count
      )
        return fail("记录不存在。", 404);
      break;
    }
    case "googleSync":
    case "import":
    case "removeReport": {
      if (!validDate(start) || !validDate(end) || end < start)
        return fail("请核对报表起止日期。");
      const where = { shopId: id, start, end, scope };
      if (action === "removeReport") {
        await db.searchReport.deleteMany({
          where: { ...where, shop: { userId } },
        });
        selected = last = undefined;
        break;
      }
      if (scope === "generativeAi" && start < "2026-05-18")
        return fail(
          "生成式 AI 搜索报表的起始日期须在 2026 年 5 月 18 日或之后。",
        );
      if (action === "googleSync") {
        try {
          await syncGoogle(id, userId, start, end, scope);
        } catch (e) {
          if ((e as { code?: string }).code === "P2002")
            return fail(
              "已有相同日期和搜索范围的报表。如需替换，请先删除该期。",
              409,
            );
          return fail(
            "Google 同步失败，请检查站点权限、授权和日期范围后重试。原有报表保留。",
            502,
          );
        }
        break;
      }
      if (
        typeof data.csv !== "string" ||
        Buffer.byteLength(data.csv) > 5 * 1024 * 1024
      )
        return fail("请选择 5 MB 以内的 CSV。");
      let rows;
      try {
        rows = parseGsc(data.csv);
      } catch (e) {
        return fail(e instanceof Error ? e.message : "无法解析 CSV。");
      }
      const hosts = new Set([
        shop.domain,
        shop.storefront && new URL(shop.storefront).host,
      ]);
      if (rows.some((r) => !hosts.has(new URL(r.url).host)))
        return fail("报表包含其他域名，请使用本店主域名或永久域名的网页报表。");
      try {
        await db.searchReport.create({
          data: { ...where, source: "GSC CSV", rows },
        });
      } catch (e) {
        if ((e as { code?: string }).code === "P2002")
          return fail(
            "已有相同日期和搜索范围的报表。如需替换，请先删除该期。",
            409,
          );
        throw e;
      }
      break;
    }
    default:
      return fail("未知操作。");
  }
  return Response.json(await readDesk(id, userId, selected, last, scope), {
    headers: { "Cache-Control": "private,no-store" },
  });
}
