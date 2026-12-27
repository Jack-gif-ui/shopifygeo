import { betterAuth } from "better-auth";
import { prismaAdapter } from "@better-auth/prisma-adapter";
import { db } from "./db";
export const origin = new URL(
  process.env.BETTER_AUTH_URL || "http://127.0.0.1:3210",
).origin;

// Dedicated login credentials are optional. Never mix halves of two clients.
const dedicated = !!(
  process.env.GOOGLE_LOGIN_CLIENT_ID?.trim() ||
  process.env.GOOGLE_LOGIN_CLIENT_SECRET?.trim()
);
const clientId = (
  dedicated ? process.env.GOOGLE_LOGIN_CLIENT_ID : process.env.GOOGLE_CLIENT_ID
)?.trim();
const clientSecret = (
  dedicated
    ? process.env.GOOGLE_LOGIN_CLIENT_SECRET
    : process.env.GOOGLE_CLIENT_SECRET
)?.trim();
export const googleLoginReady = Boolean(clientId && clientSecret);

export const auth = betterAuth({
  appName: "ShopifyGEO",
  baseURL: origin,
  database: prismaAdapter(db, { provider: "postgresql" }),
  emailAndPassword: { enabled: false },
  socialProviders:
    clientId && clientSecret
      ? {
          google: {
            clientId,
            clientSecret,
            prompt: "select_account",
            accessType: "online",
            includeGrantedScopes: false,
          },
        }
      : {},
  onAPIError: { errorURL: origin + "/?login=failed" },
  user: {
    async validateUserInfo({ user, source }) {
      if (
        source.method !== "oauth" ||
        source.oauth?.providerId !== "google" ||
        user.emailVerified !== true
      ) {
        return { error: "email_not_verified" };
      }
      // Never let another Google subject take over an existing Google binding.
      if (source.action === "link-account") {
        if (
          !user.id ||
          !user.email ||
          (!user.email.endsWith("@gmail.com") && !source.oauth.profile?.hd)
        )
          return { error: "account_not_linked" };
        const legacy = await db.user.findFirst({
          where: {
            id: user.id,
            email: user.email,
            emailVerified: true,
            accounts: {
              some: { providerId: "credential" },
              every: { providerId: "credential" },
            },
          },
          select: { id: true },
        });
        if (!legacy) return { error: "account_not_linked" };
      }
    },
  },
  account: {
    accountLinking: {
      requireLocalEmailVerified: true,
      allowDifferentEmails: false,
    },
    updateAccountOnSignIn: false,
  },
  databaseHooks: {
    account: {
      create: {
        async before(account) {
          // Only the Google subject is needed after login. Shop grants use a separate flow.
          return {
            data: {
              ...account,
              accessToken: null,
              refreshToken: null,
              idToken: null,
            },
          };
        },
      },
    },
  },
  session: { expiresIn: 60 * 60 * 24 * 7, updateAge: 86400 },
  advanced: {
    cookiePrefix: "sg-google",
    useSecureCookies: origin.startsWith("https://"),
  },
  rateLimit: {
    enabled: true,
    window: 60,
    max: 100,
    customRules: {
      "/sign-in/social": { window: 60, max: 10 },
    },
  },
});
export async function sessionFor(headers: Headers) {
  const session = await auth.api.getSession({ headers });
  if (!session) return null;
  // Sessions issued before the Google identity was linked cannot access the workspace.
  const linked = await db.account.findFirst({
    where: {
      userId: session.user.id,
      providerId: "google",
      createdAt: { lte: session.session.createdAt },
    },
    select: { id: true },
  });
  return linked ? session : null;
}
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
