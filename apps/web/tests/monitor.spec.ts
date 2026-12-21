import { expect, test } from "@playwright/test";
import { checkInsights } from "./insights-flow";
import { randomUUID } from "node:crypto";
import { config } from "dotenv";
import { Client } from "pg";
config({ path: ".env.local", quiet: true });
test("watch a catalog URL, enter citations, inspect evidence and create a task", async ({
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
          name: "Monitor QA",
        })
      ).ok(),
    ).toBeTruthy();
    const domain = randomUUID() + ".myshopify.com";
    const {
      shop: { id },
    } = await (
      await post("/api/shops", { action: "add", name: "测试店", domain })
    ).json();
    const url = "https://" + domain + "/products/flax";
    const question =
      "What are the best linen dresses for a warm summer vacation?";
    const other = "https://example.test/best-linen";
    await db.query(
      'UPDATE "Shop" SET "catalogAt"=NOW(), "connectedAt"=NOW() WHERE id=$1',
      [id],
    );
    await db.query(
      'INSERT INTO "CatalogPage" ("shopId",gid,kind,title,url,availability,"metaTitle","metaDescription","textLength",excerpt,"sourceUpdatedAt",aliases) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,0,$9,$10,$11)',
      [
        id,
        "g",
        "商品",
        "商品长标题".repeat(20),
        url,
        "有店铺网址",
        "",
        "",
        "",
        "2025-11-11",
        [],
      ],
    );
    await page.goto("/?store=" + id + "#catalog");
    await page.locator(".libtitle").click();
    await page.getByText("为此页新建监测问题").click();
    await expect(page.getByLabel("目标网址")).toHaveValue(url);
    const address = page.getByLabel("目标网址", { exact: true });
    await address.fill("flax");
    await page.getByRole("option", { name: /商品长标题/ }).click();
    await expect(address).toHaveValue(url);
    await page.getByLabel("买家会怎么问").fill(question);
    await page.getByText("保存监测问题").click();
    await expect(page.locator(".watch-list article")).toContainText(question);
    await expect(page.getByText("立即采样", { exact: true })).toBeDisabled();
    const data = await (
      await post("/api/monitor", { action: "read", id })
    ).json();
    const watchId = data.watches[0].id;
    expect(
      (await post("/api/monitor", { action: "run", id, watchId })).status(),
    ).toBe(400);
    expect(
      (
        await post("/api/monitor", {
          action: "create",
          question,
          market: "us",
          id,
          channels: ["Gemini"],
          byDomain: false,
          target: other,
        })
      ).status(),
    ).toBe(400);
    await page.getByText("录入回答", { exact: true }).click();
    const time = page.getByLabel("采样时间", { exact: true });
    const initialTime = await time.inputValue();
    await time.fill("2025-08-21 13:14");
    await time.click();
    await page.getByRole("combobox", { name: "分钟" }).click();
    await page.getByRole("option", { name: "15", exact: true }).click();
    await page.getByRole("button", { name: "完成", exact: true }).click();
    await expect(time).toHaveValue("2025-08-21 13:15");
    await time.fill(initialTime);
    await page.getByLabel("回答原文或摘录").fill("An excerpt from an answer");
    await page
      .getByLabel("回答引用的来源网址")
      .fill(url + "?utm_source=test#details\n" + other);
    await page.getByText("保存并匹配引用").click();
    await expect(page.locator(".watch-stats")).toContainText("100%");
    await page.reload();
    await page.getByRole("button", { name: "人工录入", exact: true }).click();
    const summary = page.locator(".watch-history summary");
    await summary.focus();
    await page.keyboard.press("Enter");
    await expect(page.locator(".watch-body a")).toHaveCount(2);
    await expect(page.locator(".watch-body a b")).toHaveCount(1);
    if (process.env.SG_SHOTS)
      await page.screenshot({
        path: "/private/tmp/sg-watch.png",
        fullPage: true,
      });
    await page.setViewportSize({ width: 390, height: 844 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(390);
    await page.locator(".watch-body a").last().scrollIntoViewIfNeeded();
    await expect(page.locator(".watch-body a").last()).toBeInViewport();
    if (process.env.SG_SHOTS)
      await page.screenshot({ path: "/private/tmp/sg-watch-bottom.png" });
    const exporting = page.waitForEvent("download");
    await page.getByRole("button", { name: "导出", exact: true }).click();
    expect((await exporting).suggestedFilename()).toBe("monitor-manual.csv");
    await page.getByRole("button", { name: "新建问题" }).click();
    await expect(page.getByLabel("买家会怎么问")).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(390);
    await page.getByText("取消新建").click();
    await page.getByText("录入回答", { exact: true }).click();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(390);
    await page.getByText("取消录入").click();
    await page.getByText("自动采样", { exact: true }).click();
    await expect(page.locator(".watch-stats")).not.toContainText("100%");
    await page.getByText("人工录入", { exact: true }).click();
    await page.getByRole("button", { name: "创建优化任务" }).click();
    await expect(page.getByLabel("内容草稿")).toHaveValue(
      new RegExp(question.slice(0, 22)),
    );
    await page.keyboard.press("Escape");
    await page.goto("/?store=" + id + "#catalog");
    await page.locator(".libtitle").click();
    await expect(page.getByRole("dialog")).toContainText(question);
    await test.step("Check a second store’s journeys, costs and competing links", () =>
      checkInsights(page, db, baseURL!));
  } finally {
    await db.query('DELETE FROM "User" WHERE email=$1', [email]);
    await db.end();
  }
});
