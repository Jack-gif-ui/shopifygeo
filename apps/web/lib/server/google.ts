import { createHash, randomBytes } from "node:crypto";
import { origin } from "./auth";
import { db } from "./db";
import { seal, unseal } from "./oauth";
import type { SearchRow } from "../csv";
import { resetTraffic } from "./shops";
const analyticsScope = "https://www.googleapis.com/auth/analytics.readonly";
const scope = "https://www.googleapis.com/auth/webmasters.readonly";
export const sitesUrl = "https://www.googleapis.com/webmasters/v3/sites";
const prefix = "gsc:";
const digest = (s: string) =>
  prefix + createHash("sha256").update(s).digest("hex");
export const googleCallback = origin + "/api/google/callback";
export const googleReady = () =>
  Boolean(
    process.env.GOOGLE_CLIENT_ID?.trim() &&
    process.env.GOOGLE_CLIENT_SECRET?.trim() &&
    /^[\da-f]{64}$/i.test(process.env.SHOPIFY_TOKEN_KEY ?? ""),
  );

export async function startGoogle(
  shopId: string,
  userId: string,
  sessionId: string,
  source: "gsc" | "ga" | "both" = "gsc",
) {
  if (!googleReady()) throw Error("config");
  await db.shop.findFirstOrThrow({
    where: {
      id: shopId,
      userId,
      connectedAt: { not: null },
      storefront: { not: null },
    },
    select: { id: true },
  });
  const state =
    (source === "ga" ? "a_" : source === "both" ? "t_" : "") +
    randomBytes(32).toString("hex");
  await db.$transaction([
    db.oAuthState.deleteMany({
      where: {
        digest: { startsWith: prefix },
        OR: [{ expiresAt: { lt: new Date() } }, { shopId, sessionId }],
      },
    }),
    db.oAuthState.create({
      data: {
        shopId,
        sessionId,
        digest: digest(state),
        expiresAt: new Date(Date.now() + 600000),
      },
    }),
  ]);
  const params = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID!,
    redirect_uri: googleCallback,
    response_type: "code",
    scope:
      source === "ga"
        ? [analyticsScope, "openid", "email"].join(" ")
        : source === "both"
          ? [scope, analyticsScope, "openid", "email"].join(" ")
          : scope,
    state,
    access_type: "offline",
    prompt: "consent",
  });
  return "https://accounts.google.com/o/oauth2/v2/auth?" + params;
}

export async function googleJson(url: string, init: RequestInit) {
  const response = await fetch(url, {
    ...init,
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(20000),
  });
  if (!response.ok)
    throw Object.assign(Error("google"), { status: response.status });
  return response.json();
}
async function token(payload: Record<string, string>, required = [scope]) {
  if (!googleReady()) throw Error("configuration");
  const result = await googleJson("https://oauth2.googleapis.com/token", {
    method: "POST",
    body: new URLSearchParams({
      ...payload,
      client_id: process.env.GOOGLE_CLIENT_ID!,
      client_secret: process.env.GOOGLE_CLIENT_SECRET!,
    }),
  });
  if (
    typeof result.access_token !== "string" ||
    !result.access_token ||
    (result.scope &&
      !required.every((s) => result.scope.split(" ").includes(s)))
  )
    throw Error("permission");
  return result;
}
// Older installations stored one sealed GSC or joint grant. Separate
// authorizations retain independent sealed refresh tokens in the same column.
type GoogleShop = { googleBox: string | null; googleAccount: string | null };
export function grants(shop: GoogleShop) {
  const box = shop.googleBox ?? "";
  if (!box.startsWith("v2:"))
    return { gsc: box, ga: shop.googleAccount ? box : "" };
  const [, gsc, ga] = box.split(":");
  return { gsc, ga };
}
export function grantStatus(shop: GoogleShop) {
  const { gsc, ga } = grants(shop);
  return { gsc: !!gsc, ga: !!ga };
}
function pack(gsc: string, ga: string) {
  return "v2:" + gsc + ":" + ga;
}
export function rotateGrant(shop: GoogleShop, previous: string, next: string) {
  const { gsc, ga } = grants(shop);
  return pack(gsc === previous ? next : gsc, ga === previous ? next : ga);
}
export async function refreshGoogle(id: string, box: string) {
  return token(
    {
      grant_type: "refresh_token",
      refresh_token: unseal(prefix + id, box).refresh,
    },
    [],
  );
}
type Property = { siteUrl: string; permissionLevel: string };
export function selectSite(storefront: string, entries: Property[]) {
  const u = new URL(storefront);
  const sites = new Set(
    entries
      .filter((e) =>
        ["siteOwner", "siteFullUser", "siteRestrictedUser"].includes(
          e.permissionLevel,
        ),
      )
      .map((e) => e.siteUrl),
  );
  // Prefer the HTTPS root. A parent domain property is queried only for the exact store origin.
  const options = [u.origin + "/", "sc-domain:" + u.hostname];
  if (u.hostname.startsWith("www."))
    options.push("sc-domain:" + u.hostname.slice(4));
  return options.find((site) => sites.has(site));
}

export async function finishGoogle(
  q: URLSearchParams,
  userId: string,
  sessionId: string,
) {
  if (q.getAll("state").length !== 1 || !q.get("state")) throw Error("state");
  const where = {
    sessionId,
    digest: digest(q.get("state")!),
    shop: { userId, connectedAt: { not: null } },
    expiresAt: { gt: new Date() },
  };
  const entry = await db.oAuthState.findFirstOrThrow({
    where,
    select: {
      shopId: true,
      shop: {
        select: {
          connectedAt: true,
          storefront: true,
          googleBox: true,
          googleAccount: true,
          googleSite: true,
          analyticsProperty: true,
          analyticsLabel: true,
        },
      },
    },
  });
  if (!(await db.oAuthState.deleteMany({ where })).count) throw Error("state");
  const { shopId: id, shop } = entry;
  if (
    q.has("error") ||
    !q.get("code") ||
    q.getAll("code").length !== 1 ||
    !shop.storefront
  )
    return { id, status: "cancelled" };
  try {
    const joint = q.get("state")!.startsWith("t_");
    const analytics = q.get("state")!.startsWith("a_");
    const result = await token(
      {
        grant_type: "authorization_code",
        code: q.get("code")!,
        redirect_uri: googleCallback,
      },
      joint ? [scope, analyticsScope] : analytics ? [analyticsScope] : [scope],
    );
    if (!result.refresh_token || typeof result.refresh_token !== "string")
      return { id, status: "refresh" };
    const headers = { Authorization: "Bearer " + result.access_token };
    let googleAccount: string | null = null;
    if (joint || analytics) {
      const profile = await googleJson(
        "https://openidconnect.googleapis.com/v1/userinfo",
        { headers },
      );
      if (typeof profile.email !== "string" || !profile.email_verified)
        throw Error("email");
      googleAccount = profile.email;
    }
    let site: string | undefined;
    if (!analytics) {
      const list = await googleJson(sitesUrl, { headers }).catch((e) => {
        if (!joint) throw e;
        return {};
      });
      site = selectSite(shop.storefront, list.siteEntry ?? []);
      if (!site && !joint) return { id, status: "property" };
    }
    const previous = grants(shop);
    const fresh = seal(prefix + id, {
      access: "",
      refresh: result.refresh_token,
    });
    const saved = await db.shop.updateMany({
      where: { id, userId, ...shop },
      data: {
        ...resetTraffic,
        ...(!analytics && !joint
          ? {
              googleAccount: shop.googleAccount,
              analyticsProperty: shop.analyticsProperty,
              analyticsLabel: shop.analyticsLabel,
            }
          : { googleAccount }),
        googleSite: analytics ? shop.googleSite : (site ?? null),
        googleBox: joint
          ? fresh
          : analytics
            ? pack(previous.gsc, fresh)
            : pack(fresh, previous.ga),
      },
    });
    return { id, status: saved.count ? "ok" : "failed" };
  } catch {
    return { id, status: "failed" };
  }
}

export async function syncGoogle(
  id: string,
  userId: string,
  start: string,
  end: string,
  reportScope: "overall" | "generativeAi",
) {
  const shop = await db.shop.findFirstOrThrow({
    where: { id, userId, connectedAt: { not: null } },
    select: {
      googleSite: true,
      googleBox: true,
      googleAccount: true,
      storefront: true,
      connectedAt: true,
    },
  });
  const { googleSite, googleBox, storefront } = shop;
  const { gsc } = grants(shop);
  if (
    !gsc ||
    !googleSite ||
    !storefront ||
    !selectSite(storefront, [
      { siteUrl: googleSite, permissionLevel: "siteOwner" },
    ])
  )
    throw Error("property");
  const result = await token({
    grant_type: "refresh_token",
    refresh_token: unseal(prefix + id, gsc).refresh,
  });
  const rows: SearchRow[] = [],
    seen = new Set<string>(),
    rowLimit = 25000;
  for (let startRow = 0; ; startRow += rowLimit) {
    const response = await googleJson(
      sitesUrl +
        "/" +
        encodeURIComponent(googleSite) +
        "/searchAnalytics/query",
      {
        method: "POST",
        headers: {
          Authorization: "Bearer " + result.access_token,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          startDate: start,
          endDate: end,
          type: "web",
          scope: reportScope,
          dimensions: ["page"],
          dataState: "final",
          startRow,
          rowLimit,
          dimensionFilterGroups: [
            {
              filters: [
                {
                  dimension: "page",
                  operator: "includingRegex",
                  expression:
                    "^" + storefront.replace(/[.*+?^$()|[\]\\]/g, "\\$&") + "/",
                },
              ],
            },
          ],
        }),
      },
    );
    const batch = response.rows ?? [];
    if (!Array.isArray(batch) || batch.length > rowLimit)
      throw Error("invalid data");
    for (const r of batch) {
      const u = new URL(r.keys[0]);
      if (
        u.origin !== storefront ||
        u.username ||
        u.password ||
        !Number.isSafeInteger(r.clicks) ||
        r.clicks < 0 ||
        !Number.isSafeInteger(r.impressions) ||
        r.impressions < 0
      )
        throw Error("invalid row");
      u.hash = "";
      if (seen.has(u.href)) throw Error("duplicate");
      seen.add(u.href);
      rows.push({ url: u.href, clicks: r.clicks, impressions: r.impressions });
    }
    if (batch.length < rowLimit) break;
  }
  await db.$transaction(async (tx) => {
    const saved = await tx.shop.updateMany({
      where: { id, userId, ...shop },
      data: {
        googleBox: result.refresh_token
          ? rotateGrant(
              shop,
              gsc,
              seal(prefix + id, { access: "", refresh: result.refresh_token }),
            )
          : googleBox,
      },
    });
    if (!saved.count) throw Error("connection changed");
    await tx.searchReport.create({
      data: {
        shopId: id,
        start,
        end,
        scope: reportScope,
        source: "GSC API",
        rows,
      },
    });
  });
}
