import { expect, test } from "@playwright/test";
test("HeyIce overview switches metrics, period and opens matching recommendations without writes", async ({
  page,
}) => {
  const posts: string[] = [];
  page.on("request", (r) => {
    if (r.method() === "POST") posts.push(r.url());
  });
  await page.goto("/heyice/overview");
  const home = page.locator(".ov");
  await expect(home.locator(".ov-kpi")).toHaveCount(4);
  await expect(home.locator(".ov-item").first()).toContainText(
    "Gold Rope Chain",
  );
  await expect(home.locator(".ov-value b").last()).toHaveText("1 / 2");
  if (process.env.SG_SHOTS)
    await page.screenshot({
      path: "/private/tmp/sg94-overview.png",
      fullPage: true,
    });
  await home.getByRole("button", { name: /购买收入/ }).focus();
  await page.keyboard.press("Enter");
  await expect(home).toContainText("购买收入趋势");
  await home.getByRole("button", { name: "28 天" }).click();
  await expect(home).toContainText("28 / 28 天");
  const days = home.locator(".trend-plot button");
  await expect(days).toHaveCount(28);
  await days.last().press("ArrowLeft");
  await expect(days.nth(26)).toBeFocused();
  await expect(
    home.locator('.trend-chart svg path[stroke-width="2"]').first(),
  ).toHaveAttribute("d", /^M/);
  await home.locator("summary").focus();
  await page.keyboard.press("Enter");
  await expect(home.locator("tbody tr")).toHaveCount(28);
  await expect(home.locator("table")).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  );
  await home.locator("summary").click();
  if (process.env.SG_SHOTS)
    await page.screenshot({
      path: "/private/tmp/sg94-mobile.png",
      fullPage: true,
    });
  await home.locator(".ov-item").first().click();
  await expect(page.getByRole("combobox", { name: /近期数据/ })).toContainText(
    "28 天",
  );
  await expect(page.getByRole("searchbox")).toHaveValue(/gold-rope-chain/);
  await expect(page.locator(".suggestions article")).toHaveCount(1);
  expect(posts).toEqual([]);
});
