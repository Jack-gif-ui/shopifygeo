import { summarizeStore } from "../overview";
import type { Inputs } from "../suggestions";
import { createHash, randomUUID } from "node:crypto";
import { db } from "./db";
import { audit } from "./audit";
import { readCommerce } from "./commerce";
import { gsc } from "./gsc";
import { trafficFields } from "./traffic";
import { analyse, type Board as Search, type Slice } from "../gsc";
import { recent, shift, type Payload } from "../traffic";
import { range, type Dates } from "../commerce";
import { buildSuggestions, brief, heading } from "../suggestions";
import { InputError } from "../research";
type Owner = { id: string; userId: string };
const columns = {
  id: true,
  state: true,
  title: true,
  url: true,
  body: true,
  suggestionUrl: true,
};

// Use page-only daily reports when no deep page data was fetched. Never add the two reports together.
async function daily(
  where: Owner,
  origin: string,
  site: string,
  dates: Dates,
  deep: Search,
) {
  if (deep.pages.current && deep.ai.current)
    return { search: deep, fallback: false };
  const { from, end } = range(dates);
  const rows = await db.trafficDay.findMany({
    where: {
      shopId: where.id,
      shop: { userId: where.userId },
      kind: {
        in: [
          ...(deep.pages.current ? [] : ["overall"]),
          ...(deep.ai.current ? [] : ["generativeAi"]),
        ],
      },
      property: origin + "|" + site,
      day: { gte: from, lte: end },
    },
    select: { day: true, payload: true, kind: true },
  });
  if (!rows.length) return { search: deep, fallback: false };
  const slices: Slice[] = rows.map((r) => {
    const p = r.payload as Payload;
    return {
      day: r.day,
      kind: r.kind === "overall" ? "pages" : "ai",
      limited: !!p.limited,
      payload: (p.pages ?? [])
        .filter((v) => v.impressions > 0)
        .map((v) => ({ ...v, country: "", device: "" })),
    };
  });
  const { pages, ai } = await analyse(slices, {
    size: dates.days,
    end,
    country: "",
    device: "",
  });
  return {
    search: {
      ...deep,
      pages: pages.current ? pages : deep.pages,
      ai: ai.current ? ai : deep.ai,
    },
    fallback: !!pages.current,
  };
}
export async function collect(
  where: Owner,
  days: number,
  now: Date,
  extended = false,
  sampleDays?: number,
) {
  const s = await db.shop.findFirstOrThrow({
    where,
    select: { ...trafficFields, catalogAt: true, shopifyId: true },
  });
  const origin = s.storefront;
  if (!s.connectedAt || !origin) return null;
  const dates = { end: recent(now).end, days },
    today = now.toISOString().slice(0, 10);
  const [inspections, google, ga, probes, catalog] = await Promise.all([
    audit(where, { action: "read" }),
    gsc(where, { action: "read", size: days, end: dates.end }),
    readCommerce(where, dates),
    db.probe.findMany({
      where: {
        watch: {
          shopId: where.id,
          byDomain: false,
          shop: { userId: where.userId },
        },
        ...(extended ? {} : { result: { in: ["hit", "miss"] } }),
        capturedAt: {
          gte: new Date(
            shift(today, 1 - (sampleDays ?? (extended ? 2 : 1) * days)),
          ),
          lte: now,
        },
      },
      orderBy: { capturedAt: "desc" },
      select: {
        watchId: true,
        capturedAt: true,
        channel: true,
        result: true,
        source: true,
        watch: { select: { question: true, target: true, market: true } },
      },
    }),
    db.catalogPage.findMany({
      where: { shopId: where.id, active: true },
      select: { url: true, title: true },
    }),
  ]);
  const search =
    "board" in google && google.board && s.googleSite && s.googleBox
      ? await daily(where, origin, s.googleSite, dates, google.board)
      : {};
  const input: Inputs = {
    ...search,
    dates,
    origin,
    today,
    catalog,
    commerce: ga?.board,
    runs: inspections.runs,
    samples: probes.map(({ capturedAt, watch, ...r }) => ({
      ...r,
      ...watch,
      at: capturedAt.toISOString(),
    })),
  };
  return { s, input };
}

export async function overview(
  where: Owner,
  days: unknown = 14,
  now = new Date(),
) {
  if (typeof days !== "number" || ![7, 14, 28].includes(days))
    throw new InputError("请选择 7、14 或 28 天。");
  const data = await collect(where, days, now, true);
  if (!data) return null;
  const { s, input } = data;
  const report = buildSuggestions(input);
  const linked = await db.contentTask.findMany({
    where: {
      shopId: where.id,
      shop: { userId: where.userId },
      suggestionUrl: { in: report.items.map((i) => i.url) },
    },
    select: { suggestionUrl: true, state: true },
  });
  if (
    !(await db.shop.findFirst({
      where: { ...where, ...s },
      select: { id: true },
    }))
  )
    throw new InputError("店铺授权或目录已更新，请刷新后再试。");
  return summarizeStore(input, report, linked);
}
export async function suggestions(
  where: Owner,
  b: Record<string, unknown>,
  now = new Date(),
) {
  const days = b.days ?? 14;
  if (
    typeof days !== "number" ||
    ![7, 14, 28].includes(days) ||
    (b.action !== "read" && b.action !== "plan")
  )
    throw new InputError("请检查分析周期与操作。");
  const selected = b.selected;
  if (
    b.action === "plan" &&
    (b.confirm !== true ||
      !Array.isArray(selected) ||
      !selected.length ||
      selected.length > 20 ||
      selected.some(
        (k) => typeof k !== "string" || !/^[a-f0-9]{64}$/.test(k),
      ) ||
      new Set(selected).size !== selected.length)
  )
    throw new InputError("请确认 1 至 20 条不同的建议。");
  const data = await collect(where, days, now);
  if (!data) {
    if (b.action === "read") return null;
    throw new InputError("请先连接店铺。");
  }
  const { s, input } = data;
  const { dates } = input;
  const report = buildSuggestions(input);
  const list = report.items.map((item) => ({
    ...item,
    key: createHash("sha256")
      .update(JSON.stringify([where.id, dates, item]))
      .digest("hex"),
  }));
  return db.$transaction(async (tx) => {
    if (
      !(await tx.shop.findFirst({
        where: { ...where, ...s },
        select: { id: true },
      }))
    )
      throw new InputError("店铺授权或目录已更新，请刷新后再试。");
    let count = 0;
    if (b.action === "plan" && Array.isArray(selected)) {
      const pending = list.filter((item) => selected.includes(item.key));
      if (pending.length !== selected.length)
        throw new InputError("建议依据已变化，请刷新清单后再选择。");
      const result = await tx.contentTask.createMany({
        skipDuplicates: true,
        data: pending.map((item) => ({
          id: randomUUID(),
          shopId: where.id,
          title: heading(item),
          url: item.url,
          suggestionUrl: item.url,
          state: "待处理",
          body: brief(item, dates),
        })),
      });
      count = result.count;
    }
    const linked = await tx.contentTask.findMany({
      where: {
        shopId: where.id,
        suggestionUrl: { in: list.map((i) => i.url) },
      },
      select: columns,
    });
    const tasks = new Map(linked.map((t) => [t.suggestionUrl, t]));
    return {
      ...report,
      items: list.map((i) => ({ ...i, task: tasks.get(i.url) ?? null })),
      count,
    };
  });
}
