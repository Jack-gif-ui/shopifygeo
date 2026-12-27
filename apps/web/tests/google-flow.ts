// Runs only in the test process. Exercise the real route, state, signature
// validation, session issuance and persistence without contacting Google.
import assert from "node:assert/strict";
import { generateKeyPairSync, sign } from "node:crypto";
import { config } from "dotenv";
config({ path: ".env.local", quiet: true });
const [email, origin, scenario] = process.argv.slice(2);
assert.match(email, /^(other-)?[a-f0-9-]+@example\.test$/);
assert.ok(
  [
    "http://127.0.0.1:3210",
    "http://127.0.0.1:3241",
    "https://localhost:3458",
  ].includes(origin),
);
assert.ok(
  ["127.0.0.1", "localhost"].includes(
    new URL(process.env.DATABASE_URL!).hostname,
  ),
);
process.env.BETTER_AUTH_URL = origin;
const client = (process.env.GOOGLE_LOGIN_CLIENT_ID =
  "qa.apps.googleusercontent.com");
process.env.GOOGLE_LOGIN_CLIENT_SECRET = "local-fake-google";
const encode = (value: object) =>
  Buffer.from(JSON.stringify(value)).toString("base64url");

async function run() {
  const { GET, POST } = await import("../app/api/auth/[...all]/route");
  const { db } = await import("../lib/server/db");
  try {
    const start = await POST(
      new Request(origin + "/api/auth/sign-in/social", {
        method: "POST",
        headers: {
          origin,
          "x-forwarded-for": "127.0.0.1",
          "content-type": "application/json",
        },
        body: JSON.stringify({
          provider: "google",
          scopes: ["unexpected"],
          callbackURL: "https://example.invalid/",
          hash: "#content",
        }),
      }),
    );
    assert.equal(start.status, 200);
    const url = new URL((await start.json()).url);
    const params = url.searchParams;
    assert.equal(url.origin, "https://accounts.google.com");
    assert.equal(
      params.get("redirect_uri"),
      origin + "/api/auth/callback/google",
    );
    assert.deepEqual(params.get("scope")?.split(" ").sort(), [
      "email",
      "openid",
      "profile",
    ]);
    assert.equal(params.get("access_type"), "online");
    assert.notEqual(params.get("include_granted_scopes"), "true");
    const { publicKey, privateKey } = generateKeyPairSync("rsa", {
      modulusLength: 2048,
    });
    const now = Math.floor(Date.now() / 1000);
    const claims = {
      aud: client,
      iss: "https://accounts.google.com",
      sub: scenario === "different" ? "other:" + email : email,
      email,
      email_verified: scenario !== "unverified",
      hd: "example.test",
      name: "Test",
      iat: now,
      exp: now + 300,
      nonce: params.get("nonce"),
    };
    const header = { alg: "RS256", kid: "test" };
    const data = encode(header) + "." + encode(claims);
    const id_token =
      data +
      "." +
      sign("sha256", Buffer.from(data), privateKey).toString("base64url");
    globalThis.fetch = async (input) => {
      const href = input instanceof Request ? input.url : String(input);
      if (href === "https://oauth2.googleapis.com/token")
        return Response.json({
          access_token: "qa",
          token_type: "Bearer",
          expires_in: 3600,
          id_token,
        });
      if (href === "https://www.googleapis.com/oauth2/v3/certs")
        return Response.json({
          keys: [
            { ...publicKey.export({ format: "jwk" }), ...header, use: "sig" },
          ],
        });
      throw new Error("Unexpected network request in OAuth test");
    };
    const cookie = start.headers
      .getSetCookie()
      .map((s) => s.split(";")[0])
      .join("; ");
    const query = new URLSearchParams({
      code: "qa",
      state: params.get("state")!,
      iss: claims.iss,
    });
    const result = await GET(
      new Request(origin + "/api/auth/callback/google?" + query, {
        headers: { cookie, "x-forwarded-for": "127.0.0.1" },
      }),
    );
    const token = result.headers
      .getSetCookie()
      .find((s) => s.includes("sg-google.session_token="));
    if (scenario) {
      assert.ok(!token);
      assert.match(result.headers.get("location") || "", /login=failed/);
      return;
    }
    assert.equal(result.headers.get("location"), origin + "/#content");
    assert.ok(token);
    const record = await db.account.findUniqueOrThrow({
      where: {
        providerId_accountId: { providerId: "google", accountId: email },
      },
    });
    assert.deepEqual(
      [record.accessToken, record.idToken, record.refreshToken],
      [null, null, null],
    );
    const [name, value] = token.split(";")[0].split("=");
    console.log(
      JSON.stringify({
        name,
        value,
        url: origin,
        httpOnly: true,
        secure: origin.startsWith("https:"),
      }),
    );
  } finally {
    await db.$disconnect();
  }
}
run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
