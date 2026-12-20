import { guard } from "@/lib/server/auth";
import { insights } from "@/lib/server/insights";
import { recent, shift } from "@/lib/traffic";
import { validDate } from "@/lib/analysis";
import { DataError } from "@/lib/value";
export async function POST(req: Request) {
  const auth = await guard(req);
  if (auth instanceof Response) return auth;
  const send = (body: unknown, status = 200) =>
    Response.json(body, {
      status,
      headers: { "Cache-Control": "private, no-store" },
    });
  const limit = 2_000_000;
  if (!req.body || Number(req.headers.get("content-length")) > limit)
    return send({ error: "请求过大或为空。" }, 413);
  const reader = req.body.getReader(),
    parts: Uint8Array[] = [];
  let length = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    length += value.byteLength;
    if (length > limit) {
      await reader.cancel();
      return send({ error: "请缩小文件。" }, 413);
    }
    parts.push(value);
  }
  let b;
  try {
    b = JSON.parse(Buffer.concat(parts).toString("utf8"));
  } catch {
    return send({ error: "无法读取请求。" }, 400);
  }
  if (
    !b ||
    typeof b.id !== "string" ||
    !["value", "cost", "competition", "clear", "import"].includes(b.action) ||
    ![7, 14, 28].includes(b.days) ||
    !validDate(b.end) ||
    b.end < "2000-01-01" ||
    b.end >
      (b.action === "competition"
        ? new Date().toISOString().slice(0, 10)
        : recent().end)
  )
    return send({ error: "请核对操作及日期。" }, 400);
  try {
    const data = await insights(
      { id: b.id, userId: auth.user.id },
      shift(b.end, 1 - b.days),
      b.end,
      b.days,
      b,
    );
    return data
      ? send(data)
      : send({ error: "请先连接本店 Shopify，或刷新店铺状态。" }, 404);
  } catch (e) {
    if (e instanceof DataError) return send({ error: e.message }, 400);
    return send({ error: "读取或保存失败，请刷新后重试。" }, 500);
  }
}
