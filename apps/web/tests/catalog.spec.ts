import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { config } from "dotenv";
import { Client } from "pg";
config({ path: ".env.local", quiet: true });

test("page diagnosis, real zero vs missing data, saved report, manual evidence and task on mobile", async ({
  page,
  baseURL,
}) => {
  const email = randomUUID() + "@example.test";
  const db = new Client({ connectionString: process.env.DATABASE_URL });
  await db.connect();
  const post = (path: string, data: object) =>
    page.request.post(path, { headers: { Origin: baseURL! }, data });
  try {
    expect(
      (
        await post("/api/auth/sign-up/email", {
          email,
          password: randomUUID(),
          name: "QA",
        })
      ).ok(),
    ).toBeTruthy();
    const domain = randomUUID() + ".myshopify.com";
    const {
      shop: { id },
    } = await (
      await post("/api/shops", { action: "add", name: "测试店", domain })
    ).json();
    const url = "https://" + domain + "/products/linen";
    const title = "夏日亚麻连衣裙".repeat(16);
    await db.query(
      'UPDATE "Shop" SET "catalogAt"=NOW(), "connectedAt"=NOW() WHERE id=$1',
      [id],
    );
    await db.query(
      'INSERT INTO "CatalogPage" ("shopId",gid,kind,title,url,availability,"metaTitle","metaDescription","textLength",excerpt,"sourceUpdatedAt",aliases) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,0,$9,$10,$11)',
      [id, "g", "商品", title, url, "有店铺网址", "", "", "", "2025-11-11", []],
    );
    const report = {
      action: "import",
      id,
      start: "2025-02-01",
      end: "2025-02-28",
      csv: "Top pages,Clicks,Impressions\n" + url + ",0,34",
    };
    expect(
      (
        await post("/api/catalog", {
          ...report,
          csv: "Page,Clicks,Impressions\nhttps://another.test/,0,1",
        })
      ).status(),
    ).toBe(400);
    expect(
      (
        await post("/api/catalog", {
          ...report,
          start: "2025-01-04",
          end: "2025-01-31",
          csv: report.csv.replace(",0,34", ",3,21"),
        })
      ).ok(),
    ).toBeTruthy();
    await page.goto("/?store=" + id + "#catalog");
    const row = page.locator(".liblist tbody tr").first();
    await expect(row).toContainText(title);
    await expect(row.locator("td").nth(3)).toHaveText("3");
    await page.locator(".libreport summary").click();
    await page.getByLabel("起始日期").fill(report.start);
    await page.getByLabel("结束日期").fill(report.end);
    await page.getByLabel("网页 CSV").setInputFiles({
      name: "Pages.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(report.csv),
    });
    await page.getByText("保存报表").click();
    await expect(row.locator("td").nth(3)).toHaveText("0");
    await expect(page.getByLabel("起始日期")).toHaveValue("");
    expect((await post("/api/catalog", report)).status()).toBe(409);
    await page.getByLabel("筛选页面").click();
    await page
      .getByRole("option", { name: "有展示无点击", exact: true })
      .click();
    await expect(row).toContainText("34");
    if (process.env.SG_SHOTS)
      await page.screenshot({ path: "/private/tmp/sg-catalog.png" });
    await page.setViewportSize({ width: 390, height: 844 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(390);
    await row.locator(".libtitle").focus();
    await page.keyboard.press("Enter");
    const dialog = page.getByRole("dialog", { name: /页面诊断/ });
    await expect(dialog).toBeVisible();
    await expect(dialog.locator(".libcomparison")).toContainText("展示 +13 次");
    await expect(dialog.locator(".libcomparison")).toContainText("点击 -3 次");
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await row.locator(".libtitle").click();
    await page.getByText("添加核验记录").click();
    await page.getByLabel("用户提问").fill("亚麻裙怎么搭配");
    await dialog.getByLabel("核验日期", { exact: true }).click();
    await expect(page.getByRole("grid")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeVisible();
    await expect(page.getByRole("grid")).toBeHidden();
    expect(
      await dialog
        .locator(".libproof form")
        .evaluate((el) => (el as HTMLFormElement).checkValidity()),
    ).toBe(false);
    await dialog.getByRole("combobox", { name: "结果" }).click();
    await page.getByRole("option", { name: "引用本页", exact: true }).click();
    await page.getByLabel("回答摘录或分享链接").fill("核验样本 A");
    await page.getByText("保存核验").click();
    await expect(page.locator(".librecord")).toContainText("核验样本 A");
    expect(await dialog.evaluate((d) => d.scrollWidth <= d.clientWidth)).toBe(
      true,
    );
    await page.reload();
    await expect(row).toContainText("1 / 1");
    await row.locator(".libtitle").click();
    await page.getByText("创建优化任务").click();
    await expect(page.getByLabel("内容草稿")).toHaveValue(/34 次展示/);
    await expect(page.getByLabel("关联页面")).toHaveValue(url);
    await page.getByText("保存到店铺").click();
    await expect(page.locator(".task")).toContainText("优化");
  } finally {
    await db.query('DELETE FROM "User" WHERE email=$1', [email]);
    await db.end();
  }
});
