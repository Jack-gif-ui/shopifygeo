import { test, expect } from "@playwright/test";
test("HeyIce suggestions group signals, filter, work with keyboard, simulate planning and export without writes", async ({
  page,
}) => {
  let posts = 0;
  page.on("request", (r) => {
    if (r.method() === "POST") posts++;
  });
  await page.goto("/heyice/suggestions");
  const panel = page.locator(".suggestions");
  await expect(panel.locator("article").first()).toContainText("HTTP 错误");
  if (process.env.SG_SHOTS)
    await page.screenshot({
      path: "/private/tmp/sg-suggestions.png",
      fullPage: true,
    });
  await page.getByRole("combobox", { name: "来源" }).selectOption("monitor");
  const card = panel.locator("article");
  await expect(card).toHaveCount(1);
  await expect(card).toContainText("Tennis Chain Styling Guide");
  await card.locator("summary").focus();
  await page.keyboard.press("Enter");
  await expect(card.locator("ol")).toContainText("ChatGPT");
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(card.locator("ol")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  );
  if (process.env.SG_SHOTS)
    await page.screenshot({
      path: "/private/tmp/sg-suggestions-mobile.png",
      fullPage: true,
    });
  await card.getByRole("checkbox").check();
  await page.getByRole("button", { name: /模拟批量加入/ }).click();
  await expect(card.getByText("模拟已加入")).toBeVisible();
  await page.getByRole("button", { name: "重置", exact: true }).click();
  await page
    .getByRole("combobox", { name: "任务", exact: true })
    .selectOption("added");
  await expect(card).toHaveCount(1);
  const csv = page.waitForEvent("download");
  await page.getByRole("button", { name: "导出 CSV" }).click();
  expect((await csv).suggestedFilename()).toContain("heyice-demo-suggestions");
  await page.getByRole("searchbox").fill("no-such-page");
  await expect(panel).toContainText("没有符合筛选条件");
  expect(posts).toBe(0);
});
