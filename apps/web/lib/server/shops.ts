import { db } from "./db";
export const publicFields = {
  id: true,
  name: true,
  domain: true,
  shopifyId: true,
  storefront: true,
  scope: true,
  connectedAt: true,
  syncedAt: true,
  refreshUntil: true,
} as const;
export function domainOf(s: unknown) {
  const domain =
    typeof s === "string"
      ? s
          .trim()
          .toLowerCase()
          .replace(/^https:\/\//, "")
          .replace(/\/$/, "")
      : "";
  if (!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.myshopify\.com$/.test(domain))
    return null;
  return domain;
}
export const resetTraffic = {
  googleAccount: null,
  analyticsLabel: null,
  analyticsProperty: null,
  trafficNext: null,
  trafficLease: null,
  trafficStatus: {},
  pulseData: {},
  pulseNext: null,
};
export const disconnectGoogle = {
  ...resetTraffic,
  googleBox: null,
  googleSite: null,
  states: { deleteMany: { digest: { startsWith: "gsc:" } } },
};
export const revoke = {
  ...resetTraffic,
  googleBox: null,
  googleSite: null,
  shopifyId: null,
  tokenBox: null,
  scope: null,
  connectedAt: null,
  storefront: null,
  syncedAt: null,
  expiresAt: null,
  refreshUntil: null,
};
export const missing = () =>
  Response.json({ error: "找不到这家店铺。" }, { status: 404 });
