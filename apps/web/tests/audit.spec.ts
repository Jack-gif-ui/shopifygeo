import { test, expect } from "@playwright/test";
test("technical audit demo, historical runs, graph, filters, keyboard and export", async ({
  page,
}) => {
  let posts = 0;
  page.on("request", (r) => {
    if (r.method() === "POST") posts++;
  });
  await page.goto("/heyice/audit");
  const grid = page.getByRole("region", { name: "审计页面清单" });
  const panel = page.getByRole("region", { name: "页面证据" });
  await expect(grid.locator("tbody tr")).toHaveCount(8);
  await expect(panel).toContainText("检测到 noindex");
  await expect(panel).toContainText("样本内首页不可达");
  await expect(panel).toContainText("建议补链入口");
  await expect(panel).toContainText("共同词 · custom");
  if (process.env.SG_SHOTS)
    await page.screenshot({
      path: "/private/tmp/sg-audit.png",
      fullPage: true,
    });
  await page.getByLabel("审计历史").click();
  await page.getByRole("option", { name: /^[0-9].*UTC/ }).click();
  await expect(grid).toContainText("Iced Out Chains");
  await page.getByLabel("问题分类").click();
  await page.getByRole("option", { name: "结构化数据", exact: true }).click();
  await expect(grid.locator("tbody tr")).toHaveCount(2);
  await page.getByLabel("搜索审计页面").fill("tennis chain");
  await expect(grid.locator("tbody tr")).toHaveCount(1);
  await expect(panel).toContainText("未见 Product 类型");
  const csv = page.waitForEvent("download");
  await page.getByRole("button", { name: "导出 CSV" }).click();
  expect((await csv).suggestedFilename()).toContain("heyice-demo");
  await page.setViewportSize({ width: 390, height: 844 });
  await grid.focus();
  await page.keyboard.press("ArrowRight");
  await expect
    .poll(() => grid.evaluate((e) => e.scrollLeft))
    .toBeGreaterThan(0);
  await panel.getByRole("button", { name: "Iced Out Chains" }).first().click();
  await expect(
    panel.getByRole("heading", { name: "Iced Out Chains" }),
  ).toBeVisible();
  await expect(grid.locator("tbody tr")).toHaveCount(8);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  );
  expect(posts).toBe(0);
});
