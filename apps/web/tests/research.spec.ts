import { test, expect } from "@playwright/test";
test("HeyIce demo compares competitors, switches snapshots and transfers an editable outline", async ({
  page,
}) => {
  let writes = 0;
  page.on("request", (r) => {
    if (r.method() === "POST") writes++;
  });
  await page.goto("/heyice/research");
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await expect(button("cuban link vs tennis chain")).toBeVisible();
  if (process.env.SG_SHOTS)
    await page.screenshot({
      path: "/private/tmp/sg-research.png",
      fullPage: true,
    });
  const choose = async (name: string, option: string) => {
    await page.getByRole("combobox", { name, exact: true }).click();
    await page.getByRole("option", { name: option, exact: true }).click();
    await expect(page.getByRole("listbox")).toBeHidden();
  };
  await choose("筛选意图", "购买");
  await choose("筛选意图", "全部意图");
  const market = page.getByRole("combobox", { name: "市场" });
  await market.press("Enter");
  await expect(
    page.getByRole("option", { name: "United States" }),
  ).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(
    page.getByRole("option", { name: "United Kingdom" }),
  ).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(market).toHaveText("United Kingdom");
  await choose("市场", "Canada");
  await choose("市场", "United States");
  await choose("设备", "手机");
  await choose("设备", "桌面");
  await expect(button("cuban link vs tennis chain")).toBeVisible();
  const saved = page.waitForEvent("download");
  await button("导出 CSV").click();
  expect((await saved).suggestedFilename()).toContain("heyice-demo");
  await button("竞品对比").click();
  await expect(
    page.getByRole("region", { name: "竞品覆盖对比" }),
  ).toContainText("vaultlinks.example");
  await page.setViewportSize({ width: 390, height: 844 });
  const grid = page.getByRole("region", { name: "关键词竞争矩阵" });
  await grid.focus();
  await page.keyboard.press("ArrowRight");
  await expect
    .poll(() => grid.evaluate((e) => e.scrollLeft))
    .toBeGreaterThan(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  );
  await button("cuban link vs tennis chain").click();
  await expect(page.getByText("本店 #6", { exact: true })).toBeVisible();
  await page.getByRole("combobox", { name: "查看快照" }).click();
  await page.getByRole("option", { name: /#9/ }).click();
  await expect(page.getByText("本店 #9", { exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  );
  await button("用最新结果写大纲").click();
  await expect(page.getByLabel("目标关键词")).toHaveValue(
    "cuban link vs tennis chain",
  );
  await expect(page.getByLabel("写作大纲")).toHaveValue(/everyday wear/);
  expect(writes).toBe(0);
});
