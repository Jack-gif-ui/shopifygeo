import { guard } from "@/lib/server/auth";
import { db } from "@/lib/server/db";
import { missing } from "@/lib/server/shops";
import { suggestions } from "@/lib/server/suggestions";
import { InputError } from "@/lib/research";

export async function POST(req: Request) {
  const auth = await guard(req);
  if (auth instanceof Response) return auth;
  if (Number(req.headers.get("content-length")) > 5000)
    return Response.json({ error: "请减少选择数量。" }, { status: 413 });
  const b = await req.json().catch(() => null);
  if (typeof b?.id !== "string") return missing();
  const where = { id: b.id as string, userId: auth.user.id };
  if (!(await db.shop.findFirst({ where, select: { id: true } })))
    return missing();
  try {
    return Response.json(
      { data: await suggestions(where, b) },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (e) {
    if (e instanceof InputError)
      return Response.json({ error: e.message }, { status: 400 });
    return Response.json(
      { error: "无法加载本店优化建议，请稍后刷新。" },
      { status: 500 },
    );
  }
}
