import { betterAuth } from "better-auth";
import { prismaAdapter } from "@better-auth/prisma-adapter";
import { db } from "./db";
export const origin = new URL(
  process.env.BETTER_AUTH_URL || "http://127.0.0.1:3210",
).origin;
export const auth = betterAuth({
  appName: "ShopifyGEO",
  baseURL: origin,
  database: prismaAdapter(db, { provider: "postgresql" }),
  emailAndPassword: {
    enabled: true,
    disableSignUp: process.env.SG_DISABLE_SIGNUP === "1",
    minPasswordLength: 10,
    maxPasswordLength: 128,
    autoSignIn: true,
  },
  session: { expiresIn: 60 * 60 * 24 * 7, updateAge: 86400 },
  advanced: {
    cookiePrefix: "sg",
    useSecureCookies: origin.startsWith("https://"),
  },
  rateLimit: {
    enabled: true,
    window: 60,
    max: 100,
    customRules: {
      "/sign-in/email": { window: 60, max: 10 },
      "/sign-up/email": { window: 60, max: 6 },
    },
  },
});
export const sessionFor = (headers: Headers) =>
  auth.api.getSession({ headers });
export async function guard(req: Request) {
  if (req.headers.get("origin") !== origin)
    return Response.json({ error: "无效的请求来源。" }, { status: 403 });
  const session = await sessionFor(req.headers);
  if (!session)
    return Response.json(
      { error: "登录已过期，请刷新后重新登录。" },
      { status: 401 },
    );
  return session;
}
