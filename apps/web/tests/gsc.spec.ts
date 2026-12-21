import { test, expect } from "@playwright/test";
test("HeyIce GSC page and query drilldown, AI, CSV, keyboard and mobile", async ({
  page,
}) => {
  let posts = 0;
  page.on("request", (r) => {
    if (r.method() === "POST") posts++;
  });
  await page.goto("/heyice/gsc");
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const grid = page.getByRole("region", { name: "搜索表现明细" });
  await expect(grid).toContainText("Cuban Link Chains");
  const fields = () =>
    page
      .locator(".gsc form")
      .first()
      .evaluate((form) =>
        Object.fromEntries(new FormData(form as HTMLFormElement)),
      );
  expect(await fields()).toMatchObject({ country: "", device: "" });
  if (process.env.SG_SHOTS)
    await page.screenshot({ path: "/private/tmp/sg-gsc.png", fullPage: true });
  await button("Cuban Link Chains").click();
  await expect(grid.locator("tbody tr")).toHaveCount(1);
  await expect(grid).toContainText("cuban link chain");
  await button("cuban link chain").click();
  await expect(page.locator(".gsc")).toContainText("限定关键词");
  await expect(grid.locator("tbody tr")).toHaveCount(2);
  await page.getByRole("button", { name: /点击衰退/ }).click();
  await expect(grid).toContainText("Tennis Chain Styling Guide");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("combobox", { name: "国家或地区" }).click();
  await page.getByRole("option", { name: /USA/ }).click();
  await page.getByRole("combobox", { name: "设备", exact: true }).click();
  await page.getByRole("option", { name: "手机", exact: true }).click();
  expect(await fields()).toMatchObject({ country: "USA", device: "MOBILE" });
  await button("应用筛选").click();
  await expect(page.locator(".gsc")).toContainText("USA / 手机");
  await page.getByRole("button", { name: /多页竞争/ }).click();
  await expect(grid.locator("tbody tr")).toHaveCount(2);
  await grid.focus();
  await page.keyboard.press("ArrowRight");
  await expect
    .poll(() => grid.evaluate((e) => e.scrollLeft))
    .toBeGreaterThan(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  );
  await button("Google AI 搜索").click();
  await expect(grid).not.toContainText("排名");
  const file = page.waitForEvent("download");
  await button("导出 CSV").click();
  expect((await file).suggestedFilename()).toContain("heyice-demo-ai");
  expect(posts).toBe(0);
});
