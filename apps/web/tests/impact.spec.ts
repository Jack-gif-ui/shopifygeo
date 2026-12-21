import { test, expect } from "@playwright/test";
test("article impact demo, delayed reporting, keyboard comparison and export", async ({
  page,
}) => {
  let posts = 0;
  page.on("request", (r) => {
    if (r.method() === "POST") posts++;
  });
  await page.goto("/heyice/impact");
  await expect(page.locator(".im-metrics strong")).toHaveCount(4);
  await expect(page.getByText(/新增链宽对照表/)).toHaveCount(1);
  const proof = page.locator(".im-proof details").first();
  await proof.locator("summary").click();
  await expect(proof).toContainText("来源链接");
  await proof.locator("summary").click();
  if (process.env.SG_SHOTS)
    await page.screenshot({
      path: "/private/tmp/sg-impact.png",
      fullPage: true,
    });
  const csv = page.waitForEvent("download");
  await page.getByRole("button", { name: "导出复盘" }).click();
  expect((await csv).suggestedFilename()).toContain("heyice-demo");
  await page.getByLabel("复盘事件").click();
  await page.getByRole("option", { name: /发布后连续两期/ }).click();
  await expect(page.locator(".im-periods")).toContainText("2026-09-13");
  await page.getByLabel("趋势指标").click();
  await page.getByRole("option", { name: "落地会话", exact: true }).click();
  await page.getByLabel("每期长度").click();
  await page.getByRole("option", { name: "每期 28 天", exact: true }).click();
  await page.getByText(/每日数值表 ·/).click();
  await expect(
    page.getByRole("region", { name: "每日数值" }).locator("tbody tr"),
  ).toHaveCount(28);
  await page.setViewportSize({ width: 390, height: 844 });
  const table = page.getByRole("region", { name: "两期效果" });
  await table.focus();
  await page.keyboard.press("ArrowRight");
  await expect
    .poll(() => table.evaluate((e) => e.scrollLeft))
    .toBeGreaterThan(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  );
  await page.getByLabel("选择文章").click();
  await page
    .getByRole("option", { name: /What to Check Before Ordering/ })
    .click();
  await expect(page.locator(".im-tip")).toContainText("观察期尚未结束");
  await expect(page.locator(".im-metrics strong").first()).toHaveText("—");
  if (process.env.SG_SHOTS)
    await page.screenshot({
      path: "/private/tmp/sg-impact-small.png",
      fullPage: true,
    });
  expect(posts).toBe(0);
});
