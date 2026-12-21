import { test, expect } from "@playwright/test";
test("HeyIce weekly report and alert evidence stay offline and usable at 390px", async ({
  page,
}) => {
  const posts: string[] = [];
  page.on("request", (r) => {
    if (r.method() === "POST") posts.push(r.url());
  });
  await page.goto("/heyice/overview");
  const ops = page.getByRole("region", { name: "经营提醒与周报" });
  const triggers = ops.locator("summary");
  await triggers.first().focus();
  await page.keyboard.press("Enter");
  await expect(ops.getByText(/HTTP 404/).first()).toBeVisible();
  await ops.getByRole("button", { name: "预览模拟任务" }).first().click();
  await expect(ops.getByText(/建议操作/)).toBeVisible();
  await triggers.first().click();
  await triggers.last().click();
  await expect(ops.locator(".ops-report")).toContainText(
    "2026-12-07 至 2026-12-13",
  );
  await expect(ops.locator(".ops-report")).toContainText("较上周");
  if (process.env.SG_SHOTS)
    await page.screenshot({ path: "/private/tmp/sg95-week.png" });
  await ops.getByLabel("选择自然周").click();
  await page
    .getByRole("option", { name: "2026-11-30 至 2026-12-06", exact: true })
    .click();
  await expect(ops.locator(".ops-report")).toContainText(
    "2026-11-30 至 2026-12-06",
  );
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  );
  expect(posts).toEqual([]);
});
