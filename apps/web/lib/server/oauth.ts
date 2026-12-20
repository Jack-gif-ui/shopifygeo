import {
  createHash,
  createHmac,
  randomBytes,
  createCipheriv,
  createDecipheriv,
  timingSafeEqual,
} from "node:crypto";
import { draftAllowed } from "./writer";
import { origin } from "./auth";
import { db } from "./db";
import { domainOf, revoke } from "./shops";
import { shopEndpoint } from "../shopify";
import type { Prisma } from "@/generated/prisma/client";

export const scopes = ["read_products", "read_content"];
export const callback = origin + "/api/shopify/callback";
const digest = (s: string) => createHash("sha256").update(s).digest("hex");
const key = () => Buffer.from(process.env.SHOPIFY_TOKEN_KEY ?? "", "hex");
export function configured() {
  return Boolean(
    process.env.SHOPIFY_CLIENT_ID?.trim() &&
    process.env.SHOPIFY_CLIENT_SECRET?.trim() &&
    /^[0-9a-f]{64}$/i.test(process.env.SHOPIFY_TOKEN_KEY ?? ""),
  );
}
function signature(
  message: string | Buffer,
  encoding: "hex" | "base64",
  received: string,
) {
  const secret = process.env.SHOPIFY_CLIENT_SECRET;
  if (!secret) return false;
  const expected = Buffer.from(
    createHmac("sha256", secret).update(message).digest(encoding),
  );
  const given = Buffer.from(received);
  return expected.length === given.length && timingSafeEqual(expected, given);
}
// Shopify Admin OAuth signs sorted, URL-encoded parameters. Never verify
// concatenated decoded values: delimiters in values would become ambiguous.
export function callbackIssue(q: URLSearchParams, now = Date.now()) {
  if (new Set(q.keys()).size !== q.size) return "invalid";
  const { hmac, shop, state, code, timestamp } = Object.fromEntries(q);
  if (
    !shop ||
    domainOf(shop) !== shop ||
    !hmac ||
    !/^[a-f0-9]{64}$/.test(hmac) ||
    !/^[0-9]{10}$/.test(timestamp)
  )
    return "invalid";
  const signed = new URLSearchParams();
  for (const name of Array.from(q.keys()).sort((a, b) => a.localeCompare(b))) {
    if (name !== "hmac" && name !== "signature")
      signed.append(name, q.get(name)!);
  }
  if (!signature(signed.toString().replace(/\+/g, "%20"), "hex", hmac))
    return "signature";
  if (Math.abs(now / 1000 - Number(timestamp)) > 300) return "clock";
  if (!state || !code) return "incomplete";
  return null;
}
export function validCallback(q: URLSearchParams) {
  return callbackIssue(q) === null;
}
export function seal(
  shopId: string,
  tokens: { access: string; refresh: string },
) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  cipher.setAAD(Buffer.from(shopId));
  const body = Buffer.concat([
    cipher.update(JSON.stringify(tokens)),
    cipher.final(),
  ]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString("base64");
}
export function unseal(
  shopId: string,
  box: string,
): { access: string; refresh: string } {
  const bytes = Buffer.from(box, "base64");
  const cipher = createDecipheriv("aes-256-gcm", key(), bytes.subarray(0, 12));
  cipher.setAAD(Buffer.from(shopId));
  cipher.setAuthTag(bytes.subarray(12, 28));
  return JSON.parse(
    Buffer.concat([
      cipher.update(bytes.subarray(28)),
      cipher.final(),
    ]).toString(),
  );
}
type ShopRef = { id: string; domain: string };
export async function startAuthorization(shop: ShopRef, sessionId: string) {
  if (!configured())
    return Response.json(
      { error: "请先在服务端配置 Shopify 应用凭证。" },
      { status: 503 },
    );
  const state = randomBytes(32).toString("hex");
  await db.$transaction([
    db.oAuthState.deleteMany({
      where: {
        OR: [{ expiresAt: { lt: new Date() } }, { shopId: shop.id, sessionId }],
      },
    }),
    db.oAuthState.create({
      data: {
        shopId: shop.id,
        sessionId,
        digest: digest(state),
        expiresAt: new Date(Date.now() + 600000),
      },
    }),
  ]);
  const query = new URLSearchParams({
    client_id: process.env.SHOPIFY_CLIENT_ID!,
    scope: draftAllowed(shop.domain)
      ? "read_products,write_content"
      : scopes.join(","),
    redirect_uri: callback,
    state,
  });
  return Response.json(
    { url: "https://" + shop.domain + "/admin/oauth/authorize?" + query },
    { headers: { "Cache-Control": "no-store" } },
  );
}
async function exchange(shop: ShopRef, params: Record<string, string>) {
  if (!configured() || domainOf(shop.domain) !== shop.domain)
    throw Error("configuration");
  const response = await fetch(
    "https://" + shop.domain + "/admin/oauth/access_token",
    {
      method: "POST",
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(10000),
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Accept: "application/json",
      },
      body: new URLSearchParams({
        client_id: process.env.SHOPIFY_CLIENT_ID!,
        client_secret: process.env.SHOPIFY_CLIENT_SECRET!,
        ...params,
      }),
    },
  );
  if (!response.ok) throw Error("token");
  const data = await response.json();
  const granted = String(data.scope ?? "")
    .split(",")
    .map((s) => s.trim());
  if (
    !scopes.every(
      (s) =>
        granted.includes(s) || granted.includes(s.replace("read_", "write_")),
    )
  )
    throw Error("scope");
  if (
    !data.access_token ||
    !data.refresh_token ||
    !(data.expires_in > 0) ||
    !(data.refresh_token_expires_in > 0)
  )
    throw Error("token");
  return {
    access: data.access_token as string,
    fields: {
      scope: granted.join(","),
      tokenBox: seal(shop.id, {
        access: data.access_token,
        refresh: data.refresh_token,
      }),
      expiresAt: new Date(Date.now() + data.expires_in * 1000),
      refreshUntil: new Date(Date.now() + data.refresh_token_expires_in * 1000),
    },
  };
}
// Serialise both code exchange and refresh per permanent Shopify domain.
async function lock(tx: Prisma.TransactionClient, id: string, userId: string) {
  const row = await tx.shop.findFirst({
    where: { id, userId },
    select: { domain: true },
  });
  if (!row) throw Error("missing");
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${row.domain}))`;
  await tx.$queryRaw`SELECT "id" FROM "Shop" WHERE "id"=${id} FOR UPDATE`;
  return tx.shop.findFirstOrThrow({ where: { id, userId } });
}
export async function finishAuthorization(
  q: URLSearchParams,
  userId: string,
  sessionId: string,
) {
  const issue = callbackIssue(q);
  if (issue) throw Error(issue);
  const where = {
    digest: digest(q.get("state")!),
    sessionId,
    expiresAt: { gt: new Date() },
    shop: { userId, domain: q.get("shop")! },
  };
  const entry = await db.oAuthState.findFirst({
    where: { digest: where.digest, shop: { userId } },
    select: {
      shopId: true,
      digest: true,
      sessionId: true,
      expiresAt: true,
      shop: { select: { domain: true } },
    },
  });
  if (!entry) throw Error("state");
  if (entry.expiresAt.getTime() <= Date.now()) throw Error("expired");
  if (entry.sessionId !== sessionId) throw Error("changed");
  if (entry.shop.domain !== where.shop.domain) throw Error("domain");
  try {
    await db.$transaction(
      async (tx) => {
        const shop = await lock(tx, entry.shopId, userId);
        // Consume state under the same shop lock as disconnect and uninstall.
        const used = await tx.oAuthState.deleteMany({
          where: { ...where, expiresAt: { gt: new Date() } },
        });
        if (!used.count) throw Error("invalid");
        if (
          await tx.shop.findFirst({
            where: {
              domain: shop.domain,
              id: { not: shop.id },
              shopifyId: { not: null },
            },
          })
        )
          throw Error("conflict");
        const { access, fields } = await exchange(shop, {
          code: q.get("code")!,
          expiring: "1",
        });
        const res = await fetch(shopEndpoint(shop.domain), {
          method: "POST",
          redirect: "error",
          cache: "no-store",
          signal: AbortSignal.timeout(10000),
          headers: {
            "X-Shopify-Access-Token": access,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            query:
              "query StoreIdentity { shop { id myshopifyDomain primaryDomain { url } } }",
          }),
        });
        if (!res.ok) throw Error("identity");
        const info = (await res.json()).data?.shop;
        if (
          !info ||
          info.myshopifyDomain !== shop.domain ||
          !/^gid:\/\/shopify\/Shop\/\d+$/.test(info.id)
        )
          throw Error("identity");
        await tx.shop.update({
          where: { id: shop.id, userId },
          data: {
            ...fields,
            shopifyId: info.id,
            storefront: new URL(info.primaryDomain.url).origin,
            connectedAt: new Date(),
            pulseNext: null,
            syncedAt: null,
          },
        });
      },
      { timeout: 27000 },
    );
  } catch (error) {
    // A failed exchange rolls back the transaction. Retire the one-time state.
    await db.oAuthState.deleteMany({ where: { digest: entry.digest } });
    throw error;
  }
  return entry.shopId;
}
export async function accessFor(id: string, userId: string) {
  return db.$transaction(
    async (tx) => {
      const shop = await lock(tx, id, userId);
      if (
        !shop.tokenBox ||
        !shop.expiresAt ||
        !shop.refreshUntil ||
        shop.refreshUntil.getTime() <= Date.now()
      )
        throw Error("reconnect");
      const tokens = unseal(shop.id, shop.tokenBox);
      if (shop.expiresAt.getTime() > Date.now() + 120000) return tokens.access;
      const { access, fields } = await exchange(shop, {
        grant_type: "refresh_token",
        refresh_token: tokens.refresh,
      });
      await tx.shop.update({ where: { id, userId }, data: fields });
      return access;
    },
    { timeout: 20000 },
  );
}
export async function uninstall(body: Buffer, h: Headers) {
  if (!signature(body, "base64", h.get("x-shopify-hmac-sha256") ?? ""))
    return 401;
  const domain = domainOf(h.get("x-shopify-shop-domain"));
  if (!domain || h.get("x-shopify-topic") !== "app/uninstalled") return 400;
  let data;
  try {
    data = JSON.parse(body.toString());
  } catch {
    return 400;
  }
  if (!data?.id || domain !== data.myshopify_domain) return 400;
  const sent = new Date(h.get("x-shopify-triggered-at") ?? "");
  if (!Number.isFinite(sent.getTime())) return 400;
  await db.$transaction(async (tx) => {
    const shop = await tx.shop.findFirst({
      where: {
        domain,
        shopifyId: "gid://shopify/Shop/" + data.id,
        connectedAt: { lte: sent },
      },
    });
    if (shop) {
      const result = await tx.shop.updateMany({
        where: { id: shop.id, connectedAt: shop.connectedAt },
        data: revoke,
      });
      if (result.count)
        await tx.oAuthState.deleteMany({ where: { shopId: shop.id } });
    }
  });
  return 200;
}
