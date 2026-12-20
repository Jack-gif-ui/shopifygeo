import { guard } from "@/lib/server/auth";
import { db } from "@/lib/server/db";
import { missing } from "@/lib/server/shops";
import { InputError } from "@/lib/research";
import { research, change } from "@/lib/server/research";
export async function POST(req: Request) {
  const auth = await guard(req);
  if (auth instanceof Response) return auth;
  if (Number(req.headers.get("content-length")) > 220000)
    return Response.json({ error: "文件过大。" }, { status: 413 });
  const b = await req.json().catch(() => null);
  if (typeof b?.id !== "string") return missing();
  const where = { id: b.id as string, userId: auth.user.id };
  if (!(await db.shop.findFirst({ where, select: { id: true } })))
    return missing();
  try {
    const current = b.action === "read" ? "" : await change(where, b);
    return Response.json(
      { data: await research(where), current },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (e) {
    if (e instanceof InputError)
      return Response.json({ error: e.message }, { status: 400 });
    return Response.json(
      { error: "研究记录暂时不可用，请刷新。" },
      { status: 500 },
    );
  }
}
