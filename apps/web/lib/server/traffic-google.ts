import { googleJson, selectSite, sitesUrl } from "./google";
import { canonical } from "../monitor";
import type { Payload, Kind } from "../traffic";
export type Choice = { value: string; label: string };
const headers = (access: string) => ({
  Authorization: "Bearer " + access,
  "Content-Type": "application/json",
});
export async function options(
  search: string | null | undefined,
  origin: string,
  analytics: string | null | undefined,
) {
  async function sites(): Promise<Choice[]> {
    if (!search) return [];
    const { siteEntry = [] } = await googleJson(sitesUrl, {
      headers: headers(search),
    });
    return siteEntry
      .filter((e: { siteUrl: string; permissionLevel: string }) =>
        selectSite(origin, [e]),
      )
      .map((e: { siteUrl: string }) => ({
        value: e.siteUrl,
        label: e.siteUrl,
      }));
  }
  async function properties() {
    const result: Choice[] = [];
    if (!analytics) return result;
    let next = "";
    for (let i = 0; i < 50; i++) {
      const r = await googleJson(
        "https://analyticsadmin.googleapis.com/v1beta/accountSummaries?pageSize=200" +
          (next ? "&pageToken=" + encodeURIComponent(next) : ""),
        { headers: headers(analytics) },
      );
      for (const account of r.accountSummaries ?? [])
        for (const p of account.propertySummaries ?? []) {
          if (/^properties\/[0-9]+$/.test(p.property))
            result.push({
              value: p.property,
              label: [account.displayName, p.displayName, p.property].join(
                " · ",
              ),
            });
        }
      next = r.nextPageToken;
      if (!next) return result;
    }
    throw Error("limit");
  }
  const [sitesList, ga] = await Promise.all([
    search === null ? null : sites().catch(() => null),
    analytics === null ? null : properties().catch(() => null),
  ]);
  return { search: sitesList, ga };
}
const count = (v: unknown) => {
  if (typeof v !== "number" || !Number.isSafeInteger(v) || v < 0)
    throw Error("count");
  return v;
};
const limit = 25000;
export async function searchDays(
  access: string,
  site: string,
  origin: string,
  kind: Exclude<Kind, "ga4">,
  days: string[],
) {
  const out = new Map<string, Payload>(
    days.map((day) => [day, { pages: [], queries: [] }]),
  );
  if (!selectSite(origin, [{ siteUrl: site, permissionLevel: "siteOwner" }]))
    throw Error("site");
  for (const dim of kind === "overall" ? ["page", "query"] : ["page"]) {
    const seen = new Set<string>();
    for (let startRow = 0; ; startRow += limit) {
      if (startRow >= 150000) throw Error("limit");
      const r = await googleJson(
        sitesUrl + "/" + encodeURIComponent(site) + "/searchAnalytics/query",
        {
          method: "POST",
          headers: headers(access),
          body: JSON.stringify({
            type: "web",
            scope: kind,
            startDate: days[0],
            endDate: days.at(-1),
            dimensions: ["date", dim],
            rowLimit: limit,
            startRow,
            dataState: "final",
            dimensionFilterGroups: [
              {
                filters: [
                  {
                    dimension: "page",
                    operator: "includingRegex",
                    expression:
                      "^" + origin.replace(/[.*+?^$()|[\]\\]/g, "\\$&") + "/",
                  },
                ],
              },
            ],
          }),
        },
      );
      const rows = r.rows ?? [];
      if (!Array.isArray(rows) || rows.length > limit) throw Error("data");
      for (const row of rows) {
        const [day, key] = row.keys;
        const p = out.get(day),
          k = JSON.stringify(row.keys);
        if (!p || typeof key !== "string" || !key || seen.has(k))
          throw Error("row");
        seen.add(k);
        const stats = {
          clicks: count(row.clicks),
          impressions: count(row.impressions),
          ...(kind === "overall" && Number.isFinite(row.position)
            ? { position: row.position as number }
            : {}),
        };
        if (dim === "query") p.queries!.push({ ...stats, term: key });
        else {
          const u = new URL(key);
          if (u.origin !== origin || u.username || u.password)
            throw Error("host");
          p.pages!.push({ ...stats, url: canonical(u.href) });
        }
      }
      if (rows.length < limit) break;
    }
  }
  return out;
}
export async function gaDays(
  access: string,
  property: string,
  origin: string,
  days: string[],
) {
  if (!/^properties\/[0-9]+$/.test(property)) throw Error("property");
  const out = new Map<string, Payload>(
    days.map((day) => [day, { visits: [] }]),
  );
  const host = new URL(origin).hostname;
  for (const audience of [false, true]) {
    const dimensions = audience
      ? ["date"]
      : [
          "date",
          "landingPagePlusQueryString",
          "sessionSource",
          "sessionMedium",
        ];
    const metrics = audience
      ? ["totalUsers"]
      : [
          "sessions",
          "engagedSessions",
          "keyEvents",
          "ecommercePurchases",
          "purchaseRevenue",
          "addToCarts",
          "checkouts",
          "sessionKeyEventRate:purchase",
        ];
    const seen = new Set<string>();
    for (let offset = 0; ;) {
      if (offset >= 150000) throw Error("limit");
      let r;
      try {
        r = await googleJson(
          "https://analyticsdata.googleapis.com/v1beta/" +
            property +
            ":runReport",
          {
            method: "POST",
            headers: headers(access),
            body: JSON.stringify({
              dateRanges: [{ startDate: days[0], endDate: days.at(-1) }],
              dimensions: dimensions.map((name) => ({ name })),
              metrics: metrics.map((name) => ({ name })),
              dimensionFilter: {
                filter: {
                  fieldName: "hostName",
                  stringFilter: {
                    matchType: "EXACT",
                    value: host,
                    caseSensitive: false,
                  },
                },
              },
              orderBys: dimensions.map((dimensionName) => ({
                dimension: { dimensionName },
              })),
              offset: String(offset),
              limit: String(limit),
            }),
          },
        );
      } catch (error) {
        // Retry unsupported metric combinations only before accepting any rows.
        if (
          offset === 0 &&
          metrics.length > 5 &&
          error instanceof Error &&
          "status" in error &&
          error.status === 400
        ) {
          metrics.splice(metrics.length === 8 ? 7 : 5);
          continue;
        }
        throw error;
      }
      const rows = r.rows ?? [],
        meta = r.metadata ?? {};
      if (
        !Array.isArray(rows) ||
        rows.length > limit ||
        meta.schemaRestrictionResponse?.activeMetricRestrictions?.length
      )
        throw Error("data");
      for (const p of out.values()) {
        if (
          meta.dataLossFromOtherRow ||
          meta.samplingMetadatas?.length ||
          meta.subjectToThresholding
        )
          p.limited = true;
        if (meta.currencyCode) p.currency = meta.currencyCode;
        if (meta.timeZone) p.zone = meta.timeZone;
      }
      for (const row of rows) {
        const keys: string[] = row.dimensionValues.map(
          (d: { value?: string }) => d.value ?? "",
        );
        if (
          keys.length !== dimensions.length ||
          keys.some((k) => typeof k !== "string")
        )
          throw Error("dimensions");
        const [date, path, source, medium] = keys;
        const day = date.replace(/^(\d{4})(\d\d)(\d\d)$/, "$1-$2-$3");
        const p = out.get(day),
          k = JSON.stringify(keys);
        if (!p || seen.has(k)) throw Error("row");
        seen.add(k);
        const values: number[] = row.metricValues.map((v: { value: string }) =>
          v.value?.trim() ? Number(v.value) : NaN,
        );
        if (values.length !== metrics.length || !values.every(Number.isFinite))
          throw Error("metrics");
        if (audience) {
          p.users = count(values[0]);
          continue;
        }
        const [
          sessions,
          engaged,
          events,
          purchases,
          revenue,
          carts,
          checkouts,
          purchaseRate,
        ] = values;
        if (purchaseRate != null && (purchaseRate < 0 || purchaseRate > 1))
          throw Error("invalid purchase rate");
        let url = "";
        if (/^\/(?![\/\\])/.test(path)) {
          const u = new URL(path, origin);
          if (u.origin === origin) url = canonical(u.href);
        }
        p.visits!.push({
          url,
          source,
          medium,
          sessions: count(sessions),
          engaged: count(engaged),
          events,
          purchases: count(purchases),
          ...(carts != null
            ? { carts: count(carts), checkouts: count(checkouts) }
            : {}),
          ...(purchaseRate != null ? { purchaseRate } : {}),
          revenue,
        });
      }
      offset += rows.length;
      const total = count(r.rowCount ?? 0);
      if (offset === total) break;
      if (!rows.length || offset > total) throw Error("truncated");
    }
  }
  return out;
}
