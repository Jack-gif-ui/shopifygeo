import test from "node:test";
import assert from "node:assert/strict";
import { aggregate, type Day, type Payload, type Kind } from "../lib/traffic";
import { coverage, ranges, reconcile } from "../lib/reconciliation";

const origin = "https://heyice.example",
  url = origin + "/products/ice";
const dates = ["2026-05-17", "2026-05-18", "2026-05-19", "2026-05-20"];
function sample(kind: Kind, payload: Payload, day = dates[1]): Day {
  return { kind, payload, day, updatedAt: "" };
}
function snapshot(days: Day[], range = dates.slice(1, 2)) {
  return {
    origin,
    dates: range,
    site: origin + "/",
    property: "properties/123",
    csv: [] as string[],
    ...aggregate(origin, [], days, []),
  };
}
const overall = { pages: [{ url, clicks: 0, impressions: 72 }] };
const ga = {
  zone: "Asia/Shanghai",
  currency: "USD",
  visits: [
    {
      url,
      sessions: 5,
      purchases: 1,
      revenue: 12.33,
      events: 2,
      engaged: 4,
      source: "chatgpt.com",
      medium: "referral",
    },
  ],
};

test("Coverage separates API availability, empty, absent, CSV, and limited days", () => {
  const r = snapshot(
    [
      sample("generativeAi", { pages: [] }),
      sample("generativeAi", overall, dates[2]),
      sample("overall", overall, "CSV"),
      sample("ga4", { ...ga, limited: true }),
    ],
    dates,
  );
  r.csv.push("overall");
  const c = coverage(r, "generativeAi");
  assert.deepEqual(c.empty, [dates[1]]);
  assert.deepEqual(c.missing, [dates[3]]);
  assert.equal(c.count, 2);
  assert.equal(coverage(r, "overall").count, 0);
  assert.equal(reconcile(r, "overall", "", ["0"]).metrics[0].local, null);
  assert.deepEqual(coverage(r, "ga4").limited, [dates[1]]);
  assert.deepEqual(coverage({ ...r, property: null }, "ga4").missing, []);
  assert.deepEqual(ranges([dates[0], dates[1], dates[3]]), [
    { from: dates[0], to: dates[1] },
    { from: dates[3], to: dates[3] },
  ]);
});
test("GSC URL and total differences retain zero, unknown and business parameters", () => {
  const r = snapshot([sample("overall", overall)]);
  const [a, b] = reconcile(r, "overall", url + "?utm_source=test#top", [
    "0",
    "60",
  ]).metrics;
  assert.equal(a.delta, 0);
  assert.equal(a.rate, null);
  assert.equal(b.delta, 12);
  assert.equal(b.rate, 20);
  assert.equal(
    reconcile(r, "overall", url + "?variant=8", ["0"]).metrics[0].delta,
    null,
  );
  assert.equal(reconcile(r, "overall", "", ["1"]).metrics[0].rate, -100);
  assert.equal(reconcile(r, "overall", "", []).metrics[0].delta, null);
  assert.throws(() => reconcile(r, "overall", "https://other.example/", []));
  assert.throws(() => reconcile(r, "overall", "", ["-3"]));
  assert.throws(() => reconcile(r, "overall", "", ["1.5"]));
});
test("Incomplete days, incompatible currencies, limited data and changing time zones gate comparisons", () => {
  const two = dates.slice(1, 3);
  const compare = (second?: Payload) =>
    reconcile(
      snapshot(
        [sample("ga4", ga), ...(second ? [sample("ga4", second, two[1])] : [])],
        two,
      ),
      "ga4",
      "",
      ["10", "24.67"],
    ).metrics;
  assert.equal(compare()[0].delta, null);
  assert.equal(compare({ ...ga, visits: [] })[0].delta, null);
  assert.equal(compare(ga)[1].delta, -0.01);
  assert.equal(compare({ ...ga, limited: true })[0].delta, null);
  assert.equal(compare({ ...ga, zone: undefined })[0].delta, null);
  assert.equal(compare({ ...ga, zone: "UTC" })[0].delta, null);
  const mixed = compare({ ...ga, currency: "EUR" });
  assert.equal(mixed[0].delta, 0);
  assert.equal(mixed[1].delta, null);
  assert.equal(mixed[1].local, null);
});
