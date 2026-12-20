import { sessionFor, origin } from "@/lib/server/auth";
import { finishAuthorization } from "@/lib/server/oauth";
export async function GET(req: Request) {
  const target = new URL("/", origin);
  const session = await sessionFor(req.headers);
  try {
    if (!session) throw Error("session");
    const id = await finishAuthorization(
      new URL(req.url).searchParams,
      session.user.id,
      session.session.id,
    );
    target.searchParams.set("store", id);
    target.searchParams.set("oauth", "ok");
  } catch (e) {
    const code = e instanceof Error ? e.message : "";
    const reason = [
      "invalid",
      "scope",
      "conflict",
      "session",
      "signature",
      "clock",
      "incomplete",
      "state",
      "expired",
      "changed",
      "domain",
      "token",
      "identity",
      "configuration",
    ].includes(code)
      ? code
      : e instanceof Error && e.name === "TimeoutError"
        ? "timeout"
        : "failed";
    // No callback URLs, credentials, state, query values or raw exception details.
    console.warn("[Shopify OAuth] callback rejected", reason);
    target.searchParams.set("oauth", reason);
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
