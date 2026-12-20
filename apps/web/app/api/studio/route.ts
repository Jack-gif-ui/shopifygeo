import { guard } from "@/lib/server/auth";
import { db } from "@/lib/server/db";
import { missing } from "@/lib/server/shops";
import { readCopy, readProfile } from "@/lib/studio";
import { context, studio, transition, blogs } from "@/lib/server/studio";
import { generate } from "@/lib/server/writer";
const messages: Record<string, string> = {
  profile: "请检查品牌名称与各字段长度。",
  copy: "请补充标题并检查字段长度。",
  conflict: "版本或状态已变化，请重新载入文章。",
  quality: "请先解决审核面板中的问题。",
  changed: "品牌资料、商品或店铺已变化，请重新保存并审核。",
  permission: "请确认草稿权限、目标博客与审核状态。",
  model: "请先为本店配置模型。",
  generation: "模型未返回有效结果，请检查配置和额度。",
};
export async function POST(req: Request) {
  const auth = await guard(req);
  if (auth instanceof Response) return auth;
  const fail = (error: string, status = 400) =>
    Response.json({ error }, { status });
  const ok = (body: unknown) =>
    Response.json(body, { headers: { "Cache-Control": "no-store" } });
  if (Number(req.headers.get("content-length")) > 220000)
    return fail("请求过大。", 413);
  const b = await req.json().catch(() => null);
  if (typeof b?.id !== "string") return missing();
  const where = { id: b.id as string, userId: auth.user.id };
  if (!(await db.shop.findFirst({ where, select: { id: true } })))
    return missing();
  try {
    let current: string | undefined;
    if (b.action === "profile") {
      await db.shop.update({
        where,
        data: { brandProfile: readProfile(b.profile) },
      });
    } else if (b.action !== "read") {
      const s = await context(where);
      if (b.action === "blogs") return ok({ blogs: await blogs(where, s) });
      if (b.action === "generate") {
        if (!s.models.includes(b.model)) return fail("此店未配置模型。");
        const copy = readCopy(b.content);
        const selected = s.products.filter((p) =>
          copy.products.includes(p.gid),
        );
        if (!selected.length || selected.length !== copy.products.length)
          return fail("请先关联本店有效商品。");
        const proposal = await generate(
          where.id,
          s.shop.domain,
          b.model,
          b.operation,
          copy,
          s.profile,
          selected,
        );
        return ok({ proposal, usage: (await studio(where)).usage });
      }
      if (!["save", "review", "approve", "send"].includes(b.action))
        return fail("未知操作。");
      if (["approve", "send"].includes(b.action) && b.confirmed !== true)
        return fail("需要人工确认。");
      current = await transition(where, s, b);
    }
    return ok({ current, data: await studio(where) });
  } catch (e) {
    const key = e instanceof Error ? e.message : "";
    return fail(
      Object.hasOwn(messages, key)
        ? messages[key]
        : "操作未完成，请重新加载核对状态。",
      key === "conflict" ? 409 : 400,
    );
  }
}
