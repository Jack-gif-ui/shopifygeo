import { guard } from "@/lib/server/auth";
import { db } from "@/lib/server/db";
import { missing } from "@/lib/server/shops";
import { review, ReviewError } from "@/lib/server/impact";
export async function POST(req: Request) {
  const auth = await guard(req);
  if (auth instanceof Response) return auth;
  if (Number(req.headers.get("content-length")) > 8192)
    return Response.json({ error: "请求过大。" }, { status: 413 });
  const b = await req.json().catch(() => null);
  if (typeof b?.id !== "string") return missing();
  const where = { id: b.id as string, userId: auth.user.id };
  if (!(await db.shop.findFirst({ where, select: { id: true } })))
    return missing();
  try {
    return Response.json(await review(where, b), {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (e) {
    return e instanceof ReviewError
      ? Response.json({ error: e.message }, { status: 400 })
      : Response.json({ error: "读取复盘失败，请刷新重试。" }, { status: 500 });
  }
}
