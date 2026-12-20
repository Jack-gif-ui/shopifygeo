import { baseline } from "@/lib/server/follow-up";
import { db } from "@/lib/server/db";
import { guard } from "@/lib/server/auth";
import { domainOf, publicFields, missing, revoke } from "@/lib/server/shops";
import { startAuthorization } from "@/lib/server/oauth";
export async function POST(req: Request) {
  const auth = await guard(req);
  if (auth instanceof Response) return auth;
  const userId = auth.user.id;
  const data = await req.json().catch(() => null);
  const fail = (error: string, status = 400) =>
    Response.json({ error }, { status });
  if (!data || typeof data.action !== "string") return fail("无效请求。");
  const name = typeof data.name === "string" ? data.name.trim() : "";
  if (["add", "rename"].includes(data.action) && (!name || name.length > 80))
    return fail("请输入 1–80 个字符的店铺名称。");
  if (data.action === "add") {
    const domain = domainOf(data.domain);
    if (!domain) return fail("请填写店铺的 myshopify.com 永久域名。");
    try {
      const shop = await db.shop.create({
        data: { name, userId, domain },
        select: publicFields,
      });
      return Response.json({ shop });
    } catch (e) {
      if ((e as { code?: string }).code === "P2002")
        return fail("该店铺已在当前工作区。", 409);
      throw e;
    }
  }
  if (typeof data.id !== "string") return missing();
  const where = { id: data.id, userId };
  const shop = await db.shop.findFirst({ where, select: publicFields });
  if (!shop) return missing();
  switch (data.action) {
    case "rename":
      await db.shop.update({ where, data: { name } });
      break;
    case "connect":
      return startAuthorization(shop, auth.session.id);
    case "disconnect":
      await db.shop.update({
        where,
        data: { ...revoke, states: { deleteMany: {} } },
      });
      break;
    case "remove":
      if (shop.connectedAt) return fail("请先断开 Shopify 连接。");
      if (data.confirm !== shop.domain)
        return fail("请完整输入要移除的店铺域名。");
      if (
        !(await db.shop.deleteMany({ where: { ...where, connectedAt: null } }))
          .count
      )
        return fail("店铺状态已变化，请刷新。", 409);
      break;
    case "saveTask": {
      const t = data.task;
      if (
        !t ||
        typeof t.id !== "string" ||
        !/^[0-9a-f-]{36}$/.test(t.id) ||
        typeof t.title !== "string" ||
        !t.title.trim() ||
        t.title.length > 200 ||
        typeof t.url !== "string" ||
        t.url.length > 2048 ||
        (t.url && !/^https?:\/\//i.test(t.url)) ||
        typeof t.body !== "string" ||
        t.body.length > 100000 ||
        !["待处理", "撰写中", "待审核", "已完成"].includes(t.state)
      )
        return fail("请检查标题、网址和内容，草稿最多 10 万字符。");
      const values = {
        title: t.title.trim(),
        url: t.url,
        body: t.body,
        state: t.state,
      };
      try {
        const success = await db.$transaction(
          async (tx) => {
            const old = await tx.contentTask.findFirst({
              where: { id: t.id, shopId: where.id },
              select: {
                state: true,
                url: true,
                followUp: true,
                updatedAt: true,
              },
            });
            const update = {
              ...values,
              followUp: await baseline(tx, where, values, old),
            };
            if (t.suggestionUrl) {
              const saved = await tx.contentTask.updateMany({
                where: {
                  id: t.id,
                  shopId: where.id,
                  suggestionUrl: t.url,
                  updatedAt: old?.updatedAt,
                },
                data: update,
              });
              return !!saved.count;
            }
            if (old)
              return !!(
                await tx.contentTask.updateMany({
                  where: {
                    id: t.id,
                    shopId: where.id,
                    suggestionUrl: null,
                    updatedAt: old.updatedAt,
                  },
                  data: update,
                })
              ).count;
            await tx.contentTask.create({
              data: { ...update, id: t.id, shopId: where.id },
            });
            return true;
          },
          { timeout: 15000 },
        );
        if (!success) return fail("任务已变更，请刷新后重试。", 409);
      } catch (e) {
        if ((e as { code?: string }).code === "P2002")
          return fail("任务 ID 冲突。", 409);
        throw e;
      }
      break;
    }
    case "deleteTask":
      if (
        typeof data.taskId !== "string" ||
        !(
          await db.contentTask.deleteMany({
            where: { shopId: where.id, id: data.taskId },
          })
        ).count
      )
        return fail("找不到任务。", 404);
      break;
    default:
      return fail("不支持此操作。");
  }
  return Response.json({ ok: true });
}
