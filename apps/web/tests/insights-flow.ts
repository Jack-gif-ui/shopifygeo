import { expect, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import type { Client } from "pg";
import { recent } from "../lib/traffic";
import { header } from "../lib/value";

export async function checkInsights(page: Page, db: Client, baseURL: string) {
  const post = (path: string, data: object) =>
    page.request.post(path, { headers: { Origin: baseURL }, data });
  const domain = randomUUID() + ".myshopify.com",
    origin = "https://" + domain,
    url = origin + "/blogs/style/guide",
    product = origin + "/products/chain";
  const {
    shop: { id },
  } = await (
    await post("/api/shops", { action: "add", name: "测试", domain })
  ).json();
  await db.query(
    'UPDATE "Shop" SET "storefront"=$2,"connectedAt"=NOW(),"researchDomains"=$3 WHERE id=$1',
    [id, origin, ["ice.example"]],
  );
  for (const [gid, kind, href] of [
    ["a", "博客文章", url],
    ["p", "商品", product],
  ])
    await db.query(
      `INSERT INTO "CatalogPage" ("shopId",gid,title,kind,url,availability,"metaTitle","metaDescription","textLength",excerpt,"sourceUpdatedAt",aliases,"articleLinks") VALUES($1,$2,$3,$4,$5,'已发布','','',0,'','2026-05-01','{}',$6)`,
      [
        id,
        gid,
        "超长中文标题".repeat(30),
        kind,
        href,
        JSON.stringify([product]),
      ],
    );
  const watch = randomUUID();
  await db.query(
    `INSERT INTO "Watch"(id,"shopId",question,market,target,"byDomain",channels) VALUES($1,$2,'最佳尺寸','us',$3,false,'{ChatGPT}')`,
    [watch, id, url],
  );
  await db.query(
    `INSERT INTO "Probe"(id,"watchId",channel,source,result,answer,links) VALUES($1,$2,'ChatGPT','manual','miss','private answer',$3)`,
    [randomUUID(), watch, ["https://ice.example/guide"]],
  );
  const range = recent();
  const blocked = await page.request.post("/api/insights", {
    headers: { Origin: "https://other.example" },
    data: { id, action: "value", days: 28, end: range.end },
  });
  expect(blocked.status()).toBe(403);
  const r = await post("/api/insights", {
    id,
    action: "competition",
    days: 28,
    end: new Date().toISOString().slice(0, 10),
  });
  expect(r.headers()["cache-control"]).toContain("no-store");
  expect(await r.text()).not.toContain("private answer");
  await page.goto("/?store=" + id + "#value");
  const panel = page.locator(".ins").first();
  await panel.getByText(/制作成本与预计回报/).click();
  await panel.getByLabel("人工编辑").fill("86.75");
  await panel.getByRole("button", { name: "保存成本" }).click();
  await expect(panel).toContainText("已录入");
  await page.reload();
  await panel.getByText(/制作成本与预计回报/).click();
  await expect(panel.getByLabel("人工编辑")).toHaveValue("86.75");
  await panel.getByText(/导入商品路径/).click();
  const row = [
    range.end,
    url,
    product,
    "session1",
    1,
    1,
    "oid1",
    "99.95",
    "USD",
    "direct",
  ];
  await panel.locator("input[type=file]").setInputFiles({
    name: "journey.csv",
    mimeType: "text/csv",
    buffer: Buffer.from([header.join(","), row.join(",")].join("\n")),
  });
  await panel.getByText("导入当前周期").click();
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "确认" })
    .click();
  await expect(panel).toContainText("直接收入 USD 99.95");
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  );
  await panel.getByText("创建优化任务").click();
  await expect(page.getByLabel("关联页面", { exact: false })).toHaveValue(url);
  await page.keyboard.press("Escape");
  await page.goto("/?store=" + id + "#competition");
  await expect(panel).toContainText("最佳尺寸");
  await panel.getByText("创建优化任务").click();
  await expect(page.getByLabel("内容草稿")).toHaveValue(/ice.example/);
  await page.keyboard.press("Escape");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  );
}
