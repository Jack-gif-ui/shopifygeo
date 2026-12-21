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
  const priorities = panel.getByRole("tablist", { name: "建议优先级" });
  await page.evaluate(() => document.fonts.ready);
  // A transparent tab underline used to add one scrollable pixel beside P3.
  expect(
    await priorities.evaluate((tabs) => {
      const viewport = tabs.parentElement!;
      return viewport.scrollHeight - viewport.clientHeight;
    }),
  ).toBe(0);
  const disclosure = panel.getByRole("button", { name: /优先级与数据限制/ });
  await disclosure.click();
  await expect(panel.getByText(/P1 包括/)).toBeVisible();
  await disclosure.press("Enter");
  await expect(panel.getByText(/P1 包括/)).toBeHidden();

  const all = panel.getByRole("tab", { name: /全部/ });
  await all.focus();
  await page.keyboard.press("ArrowRight");
  await expect(panel.getByRole("tab", { name: /P1/ })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await expect(panel.locator("article").first()).toContainText("P1");
  await all.click();
  const batch = panel.getByRole("button", { name: /模拟批量加入/ });
  await expect(batch).toBeDisabled();
  await expect(batch).toHaveCSS("opacity", "1");
  await panel.getByRole("button", { name: "选择可见未加入项" }).click();
  await expect(batch).toBeEnabled();
  await all.click();
  await expect(batch).toBeDisabled();
  await page.getByRole("combobox", { name: "来源" }).click();
  await page.getByRole("option", { name: "AI 引用", exact: true }).click();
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
  await page.getByRole("combobox", { name: "任务", exact: true }).click();
  await page.getByRole("option", { name: "已加入", exact: true }).click();
  await expect(card).toHaveCount(1);
  const csv = page.waitForEvent("download");
  await page.getByRole("button", { name: "导出 CSV" }).click();
  expect((await csv).suggestedFilename()).toContain("heyice-demo-suggestions");
  await page.getByRole("searchbox").fill("no-such-page");
  await expect(panel).toContainText("没有符合筛选条件");
  expect(posts).toBe(0);
});
