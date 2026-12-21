import { test, expect } from "@playwright/test";
test("HeyIce commerce segments and purchase performance, accessible mobile and CSV", async ({
  page,
}) => {
  let posts = 0;
  page.on("request", (r) => {
    if (r.method() === "POST") posts++;
  });
  await page.goto("/heyice/commerce");
  const grid = page.getByRole("region", { name: "落地页转化明细" });
  await expect(grid).toContainText("Cuban Link Size Guide");
  if (process.env.SG_SHOTS)
    await page.screenshot({
      path: "/private/tmp/sg-commerce.png",
      fullPage: true,
    });
  await grid.getByRole("button", { name: /Cuban Link Size Guide/ }).click();
  await expect(grid).toContainText("AI · ChatGPT");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("combobox", { name: "对比周期" }).click();
  await page.getByRole("option", { name: "7 天", exact: true }).click();
  await page.getByRole("button", { name: "查看报表" }).click();
  await expect(page.locator(".commerce")).toContainText("已取 7/7 天");
  await page.getByRole("combobox", { name: "页面类型" }).click();
  await page.getByRole("option", { name: "博客文章", exact: true }).click();
  await page.getByRole("combobox", { name: "转化信号" }).click();
  await page.getByRole("option", { name: "有结账未购买", exact: true }).click();
  await expect(grid.locator("tbody tr")).toHaveCount(1);
  await expect(grid).toContainText("Tennis Chain Styling Guide");
  await expect(page.locator(".rs-stats strong").nth(1)).toHaveText("0.00%");
  await grid.focus();
  await page.keyboard.press("ArrowRight");
  await expect
    .poll(() => grid.evaluate((e) => e.scrollLeft))
    .toBeGreaterThan(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  );
  if (process.env.SG_SHOTS)
    await page.screenshot({
      path: "/private/tmp/sg-commerce-mobile.png",
      fullPage: true,
    });
  const csv = page.waitForEvent("download");
  await page.getByRole("button", { name: "导出 CSV" }).click();
  expect((await csv).suggestedFilename()).toContain("heyice-demo-commerce");
  await page.getByRole("button", { name: "重置筛选" }).click();
  await page.getByRole("combobox", { name: "渠道" }).click();
  await page.getByRole("option", { name: "所有 AI 来源", exact: true }).click();
  await expect(page.locator(".commerce")).toContainText("所有 AI 来源");
  await page
    .getByRole("searchbox", { name: "搜索落地页" })
    .fill("no_such_landing_page");
  await expect(page.locator(".rs-stats strong").first()).toHaveText("—");
  expect(posts).toBe(0);
});
