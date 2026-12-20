import { readCatalog } from "@/lib/shopify";
import { db } from "@/lib/server/db";
import { guard } from "@/lib/server/auth";
import { accessFor } from "@/lib/server/oauth";
import { missing } from "@/lib/server/shops";
export async function POST(req: Request) {
  const session = await guard(req);
  if (session instanceof Response) return session;
  const id = (await req.json().catch(() => null))?.id;
  if (typeof id !== "string") return missing();
  const where = { id, userId: session.user.id };
  const shop = await db.shop.findFirst({
    where,
    select: { domain: true, connectedAt: true },
  });
  if (!shop) return missing();
  if (!shop.connectedAt)
    return Response.json({ error: "请先完成 Shopify 授权。" }, { status: 409 });
  try {
    const data = await readCatalog(
      shop.domain,
      await accessFor(id, where.userId),
    );
    const updated = await db.shop.updateMany({
      where: { ...where, connectedAt: shop.connectedAt },
      data: { syncedAt: new Date() },
    });
    if (!updated.count) return missing();
    return Response.json(data, {
      headers: { "Cache-Control": "private,no-store" },
    });
  } catch {
    return Response.json(
      { error: "读取失败，请检查网络和授权状态，必要时重新授权。" },
      { status: 502 },
    );
  }
}
