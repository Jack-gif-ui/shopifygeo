import { db } from "./db";
import { connection } from "./traffic";
import { googleJson, googleReady, selectSite } from "./google";
import { AuditError, crawl, reader, targets, validOrigin } from "./audit-crawl";
import { limit, type Board, type Snapshot, type Inspection } from "../audit";
import { safeLink } from "../monitor";
type Owner = { id: string; userId: string };
const str = (v: unknown) => (typeof v === "string" ? v.slice(0, 500) : "");
export async function inspect(
  where: Owner,
  site: string,
  origin: string,
  url: string,
): Promise<Inspection> {
  const { s, access } = await connection(where);
  if (
    s.storefront !== origin ||
    s.googleSite !== site ||
    new URL(url).origin !== origin
  )
    throw new AuditError("店铺或 Google 资源已变化。");
  const result = await googleJson(
    "https://searchconsole.googleapis.com/v1/urlInspection/index:inspect",
    {
      method: "POST",
      headers: {
        Authorization: "Bearer " + access,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        inspectionUrl: url,
        siteUrl: site,
        languageCode: "zh-CN",
      }),
    },
  );
  const g = result?.inspectionResult?.indexStatusResult;
  if (!g || !str(g.verdict))
    throw new AuditError("Google 没有返回索引结果，之前的结果仍保留。");
  return {
    site,
    at: new Date().toISOString(),
    verdict: str(g.verdict),
    coverage: str(g.coverageState),
    lastCrawl: str(g.lastCrawlTime),
    googleCanonical: safeLink(g.googleCanonical),
  };
}
export async function audit(
  where: Owner,
  b: Record<string, unknown>,
  open = reader,
): Promise<Board> {
  const s = await db.shop.findFirstOrThrow({
    where,
    select: {
      storefront: true,
      shopifyId: true,
      connectedAt: true,
      catalogAt: true,
      googleSite: true,
      googleBox: true,
      pages: {
        where: { active: true, url: { not: "" } },
        select: { title: true, url: true, kind: true },
        orderBy: { gid: "asc" },
      },
    },
  });
  const origin = s.storefront ?? "",
    list = targets(origin, s.pages);
  const connected = !!(
    validOrigin(origin) &&
    s.connectedAt &&
    s.catalogAt &&
    s.shopifyId
  );
  const site = s.googleSite;
  const google = !!(
    connected &&
    site &&
    s.googleBox &&
    googleReady() &&
    selectSite(origin, [{ siteUrl: site, permissionLevel: "siteOwner" }])
  );
  const guard = {
    ...where,
    storefront: s.storefront,
    connectedAt: s.connectedAt,
    catalogAt: s.catalogAt,
    shopifyId: s.shopifyId,
  };
  if (b.action !== "read") {
    if (!connected || b.confirm !== true)
      throw new AuditError("请先授权并同步店铺，然后确认检查。");
    if (b.action === "scan") {
      const batch = b.batch ?? 1;
      if (
        typeof batch !== "number" ||
        !Number.isInteger(batch) ||
        batch < 1 ||
        batch > Math.max(1, Math.ceil(list.length / limit))
      )
        throw new AuditError("批次无效。");
      const acquired = await db.shop.updateMany({
        where: {
          ...guard,
          OR: [{ auditAfter: null }, { auditAfter: { lte: new Date() } }],
        },
        data: { auditAfter: new Date(Date.now() + 65000) },
      });
      if (!acquired.count)
        throw new AuditError(
          "审计正在执行或刚完成，请在上次开始 65 秒后重试。",
        );
      const selected = [
        { url: origin + "/", title: "店铺首页", kind: "首页" },
        ...list.slice((batch - 1) * limit, batch * limit),
      ];
      const result = await crawl(origin, selected, await open(origin));
      const report: Snapshot = { ...result, batch, total: list.length + 1 };
      await db.$transaction(async (tx) => {
        if (!(await tx.shop.findFirst({ where: guard, select: { id: true } })))
          throw new AuditError("店铺或目录已更新，请重新检查。");
        await tx.auditRun.create({
          data: { shopId: where.id, origin, report },
        });
        const stale = await tx.auditRun.findMany({
          where: { shopId: where.id },
          orderBy: { createdAt: "desc" },
          skip: 5,
          select: { id: true },
        });
        if (stale.length)
          await tx.auditRun.deleteMany({
            where: { shopId: where.id, id: { in: stale.map((r) => r.id) } },
          });
      });
    } else if (b.action === "inspect") {
      if (!site || !google)
        throw new AuditError("请先关联本店的 Search Console 站点。");
      const run = await db.auditRun.findFirst({
        where: { shopId: where.id, shop: guard, origin },
        orderBy: { createdAt: "desc" },
      });
      if (!run || run.id !== b.runId)
        throw new AuditError("请在最新审计中选择页面。");
      const report = run.report as unknown as Snapshot;
      const page = report.pages.find((p) => p.url === b.url);
      if (
        !page ||
        (page.url !== origin + "/" && !list.some((p) => p.url === page.url))
      )
        throw new AuditError("请选择当前店铺目录中的页面。");
      const acquired = await db.shop.updateMany({
        where: {
          ...guard,
          googleSite: site,
          OR: [
            { inspectionAfter: null },
            { inspectionAfter: { lte: new Date() } },
          ],
        },
        data: { inspectionAfter: new Date(Date.now() + 45000) },
      });
      if (!acquired.count)
        throw new AuditError("上次索引检查开始后请等待 45 秒。");
      page.inspection = await inspect(where, site, origin, page.url);
      const saved = await db.auditRun.updateMany({
        where: { id: run.id, shop: { ...guard, googleSite: site } },
        data: { report },
      });
      if (!saved.count) throw new AuditError("审计或授权已变化，请刷新。");
    } else throw new AuditError("未知操作。");
  }
  const runs = connected
    ? await db.auditRun.findMany({
        where: { shopId: where.id, origin, shop: guard },
        orderBy: { createdAt: "desc" },
        take: 5,
      })
    : [];
  return {
    origin,
    connected,
    google,
    count: list.length,
    runs: runs.map((r) => {
      const data = r.report as unknown as Snapshot;
      for (const p of data.pages)
        if (p.inspection?.site !== site || !google) delete p.inspection;
      return { ...data, id: r.id, at: r.createdAt.toISOString() };
    }),
  };
}
