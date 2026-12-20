import { db } from "./db";
import {
  events,
  windows,
  compareArticle,
  type Input,
  type Article,
} from "../impact";
import { validDate } from "../analysis";
import { safeLink } from "../monitor";
import { recent, shift, type Day, type Payload, type Kind } from "../traffic";
type Owner = { id: string; userId: string };
export class ReviewError extends Error {}
export async function review(where: Owner, b: Record<string, unknown>) {
  const shop = await db.shop.findFirstOrThrow({
    where,
    select: {
      storefront: true,
      catalogAt: true,
      googleSite: true,
      analyticsProperty: true,
      trafficStatus: true,
      pages: {
        where: { active: true, kind: "博客文章", url: { not: "" } },
        select: { title: true, gid: true, url: true, publishedAt: true },
        orderBy: [
          { publishedAt: { sort: "desc", nulls: "last" } },
          { gid: "asc" },
        ],
      },
      stories: {
        where: { remoteId: { not: null } },
        select: { remoteId: true },
      },
      articleChanges: { orderBy: { day: "desc" } },
    },
  });
  const origin = shop.storefront ?? "",
    today = new Date().toISOString().slice(0, 10),
    cutoff = recent().end;
  const ids = new Set(shop.stories.map((s) => s.remoteId));
  const articles: Article[] = shop.pages
    .filter((p) => safeLink(p.url) && new URL(p.url).origin === origin)
    .map((p) => ({
      gid: p.gid,
      url: p.url,
      title: p.title,
      published: p.publishedAt?.slice(0, 10) ?? "",
      fromStudio: ids.has(p.gid),
      changes: shop.articleChanges
        .filter((c) => c.gid === p.gid && c.url === p.url)
        .map(({ day, note, id }) => ({ day, note, id })),
    }));
  const sync = shop.trafficStatus as {
    errors?: string[];
    start?: string;
    end?: string;
  } | null;
  const metadata = {
    articles,
    today,
    catalogAt: shop.catalogAt?.toISOString(),
    errors: sync?.errors ?? [],
  };
  const article =
    b.gid === undefined && b.action === "read"
      ? articles[0]
      : articles.find((p) => p.gid === b.gid);
  if (
    !article ||
    typeof b.action !== "string" ||
    !["read", "mark", "remove"].includes(b.action)
  ) {
    if (!articles.length && b.action === "read" && b.gid === undefined)
      return { ...metadata, report: null };
    throw new ReviewError("请选择本店已同步的已发布文章。");
  }
  const size = b.size ?? 14;
  if (typeof size !== "number" || ![7, 14, 28].includes(size))
    throw new ReviewError("请选择 7、14 或 28 天。");
  let selected = b.eventId;
  if (b.action === "mark") {
    if (
      !validDate(b.day) ||
      b.day > today ||
      b.day < "2000-01-01" ||
      b.day < article.published ||
      typeof b.note !== "string" ||
      !b.note.trim() ||
      b.note.length > 160 ||
      b.note.includes("\0")
    )
      throw new ReviewError("请填写改版说明，日期应介于发布日与今天之间。");
    if (article.changes.length >= 50)
      throw new ReviewError("这篇文章最多保留 50 个改版日期。");
    const data = {
      day: b.day,
      note: b.note.trim(),
      shopId: where.id,
      gid: article.gid,
      url: article.url,
    };
    const change = await db.articleChange
      .create({ data, select: { id: true, day: true, note: true } })
      .catch((e) => {
        if (e.code === "P2002") throw new ReviewError("这一天已有改版记录。");
        throw e;
      });
    article.changes.unshift(change);
    article.changes.sort((a, b) => b.day.localeCompare(a.day));
    selected = change.id;
  } else if (b.action === "remove") {
    if (
      typeof selected !== "string" ||
      !article.changes.some((c) => c.id === selected)
    )
      throw new ReviewError("请选择本篇的改版记录。");
    await db.articleChange.deleteMany({
      where: {
        id: selected,
        shopId: where.id,
        gid: article.gid,
        shop: { userId: where.userId },
      },
    });
    article.changes = article.changes.filter((c) => c.id !== selected);
    selected = undefined;
  }
  const options = events(article);
  const event =
    selected === undefined
      ? options[0]
      : options.find((e) => e.id === selected);
  if (!event && selected !== undefined)
    throw new ReviewError("记录已变化，请重新加载。");
  if (!event) return { ...metadata, gid: article.gid, report: null };
  const periods = windows(event, size);
  const start = periods[0].start,
    end = periods[1].end;
  const scope = { shopId: where.id, shop: { userId: where.userId } };
  const [records, probes, csv] = await Promise.all([
    db.trafficDay.findMany({
      where: {
        ...scope,
        day: { gte: start, lte: end },
        OR: [
          ...(shop.googleSite
            ? [
                {
                  kind: { in: ["overall", "generativeAi"] },
                  property: origin + "|" + shop.googleSite,
                },
              ]
            : []),
          ...(shop.analyticsProperty
            ? [{ kind: "ga4", property: origin + "|" + shop.analyticsProperty }]
            : []),
        ],
      },
      select: { day: true, kind: true, payload: true, updatedAt: true },
    }),
    db.probe.findMany({
      where: {
        watch: scope,
        capturedAt: { gte: new Date(start), lt: new Date(shift(end, 1)) },
      },
      orderBy: { capturedAt: "desc" },
      select: {
        watch: { select: { question: true } },
        links: true,
        answer: true,
        source: true,
        result: true,
        channel: true,
        capturedAt: true,
      },
    }),
    db.searchReport.findMany({
      where: { ...scope, source: "GSC CSV", OR: [...periods] },
      select: { start: true, end: true, scope: true, rows: true },
    }),
  ]);
  const days: Day[] = records.map((r) => ({
    day: r.day,
    kind: r.kind as Kind,
    payload: r.payload as Payload,
    updatedAt: r.updatedAt.toISOString(),
  }));
  const samples = probes.map(({ watch, capturedAt, ...p }) => ({
    ...p,
    day: capturedAt.toISOString().slice(0, 10),
    question: watch.question,
  }));
  const report = compareArticle(
    article.url,
    event,
    size,
    { days, samples, csv: csv as unknown as Input["csv"] },
    cutoff,
  );
  return { ...metadata, gid: article.gid, eventId: event.id, report };
}
