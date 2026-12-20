import { origin, sessionFor } from "@/lib/server/auth";
import { finishGoogle } from "@/lib/server/google";
export async function GET(req: Request) {
  const target = new URL("/#sources", origin);
  const auth = await sessionFor(req.headers);
  try {
    if (!auth) throw Error();
    const { id, status } = await finishGoogle(
      new URL(req.url).searchParams,
      auth.user.id,
      auth.session.id,
    );
    target.searchParams.set("store", id);
    target.searchParams.set("gsc", status);
  } catch {
    target.searchParams.set("gsc", "expired");
  }
  return new Response(null, {
    status: 303,
    headers: {
      location: target.href,
      "cache-control": "no-store",
      "referrer-policy": "no-referrer",
    },
  });
}
