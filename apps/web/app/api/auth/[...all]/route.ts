import { auth, googleLoginReady, origin } from "@/lib/server/auth";

const missing = () => new Response(null, { status: 404 });

export function GET(req: Request) {
  if (new URL(req.url).pathname !== "/api/auth/callback/google")
    return missing();
  return auth.handler(req);
}

export async function POST(req: Request) {
  const path = new URL(req.url).pathname;
  if (path === "/api/auth/sign-out") return auth.handler(req);
  if (path !== "/api/auth/sign-in/social") return missing();
  if (req.headers.get("origin") !== origin)
    return new Response(null, { status: 403 });
  if (!googleLoginReady) return new Response(null, { status: 503 });
  const data = await req.json().catch(() => null);
  if (data?.provider !== "google") return new Response(null, { status: 400 });
  // Only initiate a Google redirect. Clients cannot append API scopes, tokens or external redirects.
  const hash =
    typeof data.hash === "string" && /^#[a-z-]{1,32}$/.test(data.hash)
      ? data.hash
      : "";
  const headers = new Headers(req.headers);
  headers.delete("content-length");
  headers.set("content-type", "application/json");
  return auth.handler(
    new Request(req.url, {
      method: "POST",
      headers,
      body: JSON.stringify({
        provider: "google",
        callbackURL: origin + "/" + hash,
        errorCallbackURL: origin + "/?login=failed",
      }),
    }),
  );
}
