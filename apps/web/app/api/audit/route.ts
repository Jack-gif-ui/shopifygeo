import { guard } from "@/lib/server/auth";
import { db } from "@/lib/server/db";
import { missing } from "@/lib/server/shops";
import { audit } from "@/lib/server/audit";
import { AuditError } from "@/lib/server/audit-crawl";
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
    return Response.json(await audit(where, b), {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (e) {
    return e instanceof AuditError
      ? Response.json({ error: e.message }, { status: 400 })
      : Response.json(
          {
            error:
              b.action === "inspect"
                ? "索引查询失败，请检查 Google 授权与配额。"
                : "未能完成审计，请检查店面连接或刷新重试。",
          },
          { status: 500 },
        );
  }
}
