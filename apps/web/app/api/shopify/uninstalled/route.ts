import { uninstall } from "@/lib/server/oauth";
export async function POST(req: Request) {
  const status = await uninstall(
    Buffer.from(await req.arrayBuffer()),
    req.headers,
  );
  return new Response(null, { status });
}
