import { guard } from "@/lib/server/auth";
import { db } from "@/lib/server/db";
import { missing } from "@/lib/server/shops";
import { operations } from "@/lib/server/operations";
import { InputError } from "@/lib/research";
export async function POST(req: Request) {
  const auth = await guard(req);
  if (auth instanceof Response) return auth;
  if (Number(req.headers.get("content-length")) > 8192)
    return Response.json({ error: "请求过大。" }, { status: 413 });
  const body = await req.json().catch(() => null);
  if (typeof body?.id !== "string") return missing();
  const where = { id: body.id as string, userId: auth.user.id };
  if (!(await db.shop.findFirst({ where, select: { id: true } })))
    return missing();
  try {
    return Response.json(
      { data: await operations(where, body) },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (e) {
    return Response.json(
      {
        error:
          e instanceof InputError
            ? e.message
            : "无法读取经营数据，请稍后再试。",
      },
      { status: e instanceof InputError ? 400 : 500 },
    );
  }
}
