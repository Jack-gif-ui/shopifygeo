import { guard } from "@/lib/server/auth";
import { db } from "@/lib/server/db";
import { missing } from "@/lib/server/shops";
import { InputError } from "@/lib/research";
import { gsc } from "@/lib/server/gsc";
export async function POST(req: Request) {
  const auth = await guard(req);
  if (auth instanceof Response) return auth;
  if (Number(req.headers.get("content-length")) > 5000)
    return Response.json({ error: "请求过长。" }, { status: 413 });
  const b = await req.json().catch(() => null);
  if (typeof b?.id !== "string") return missing();
  const where = { id: b.id as string, userId: auth.user.id };
  if (!(await db.shop.findFirst({ where, select: { id: true } })))
    return missing();
  try {
    return Response.json(await gsc(where, b), {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (e) {
    if (e instanceof InputError)
      return Response.json({ error: e.message }, { status: 400 });
    return Response.json(
      { error: "读取失败，请检查 Google 授权或稍后重试。已完成的日期会保留。" },
      { status: 500 },
    );
  }
}
