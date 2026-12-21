import { test, expect } from "@playwright/test";
test("HeyIce value and competition work offline, keyboard and 390px", async ({
  page,
}) => {
  const writes: string[] = [];
  page.on("request", (r) => {
    if (r.method() === "POST") writes.push(r.url());
  });
  const response = await page.goto("/heyice/value");
  expect(response?.headers()["x-content-type-options"]).toBe("nosniff");
  const panel = page.locator(".ins").first();
  await expect(panel).toContainText("直接收入 USD 1,450");
  await expect(panel).toContainText("350 个会话");
  await panel.locator("summary").last().focus();
  await page.keyboard.press("Enter");
  await expect(panel.locator("output")).toContainText("ROI");
  await expect(panel.locator(".ins-stage").last()).toContainText("15 个会话");
  if (process.env.SG_TMP)
    await page.screenshot({
      path: process.env.SG_TMP + "/value.png",
      fullPage: true,
    });
  await panel.getByLabel("人工编辑").fill("0");
  await expect(panel.locator("output")).toContainText("总成本 USD 55");
  await panel.getByRole("button", { name: "反查文章" }).first().click();
  await expect(panel.locator(".ins-article")).toHaveCount(1);
  await panel.getByLabel("按商品反查").click();
  await page.getByRole("option", { name: "全部关联商品", exact: true }).click();
  await panel.getByRole("button", { name: /^潜力内容/ }).click();
  await expect(panel.locator(".ins-article")).toHaveCount(1);
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  );
  await panel.getByText("预览优化任务").click();
  await expect(panel.getByRole("status")).toContainText("模拟任务");
  await page.goto("/heyice/competition");
  await expect(panel).toContainText("内容缺口");
  await panel.getByLabel("平台").click();
  await page.getByRole("option", { name: "ChatGPT", exact: true }).click();
  await expect(panel.locator(".ins-gap").first()).toContainText("ChatGPT");
  await panel.getByLabel("平台").click();
  await page.getByRole("option", { name: "全部平台", exact: true }).click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  );
  const download = page.waitForEvent("download");
  await panel.getByText("导出引用证据").click();
  expect((await download).suggestedFilename()).toContain("引用证据");
  await page.setViewportSize({ width: 1440, height: 990 });
  if (process.env.SG_TMP)
    await page.screenshot({ path: process.env.SG_TMP + "/competition.png" });
  expect(writes).toEqual([]);
});
test("Optional article click hook only emits clean same-store product paths", async ({
  page,
  baseURL,
}) => {
  await page.route("**/blogs/style/chain*", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: `
    <a href="/collections/style/products/cuban?variant=42#ref"><span>chain</span></a>
    <a href="https://off.example/products/chain">external</a>
    <a href="/collections/style">category</a>`,
    }),
  );
  await page.goto("/blogs/style/chain?utm_source=test");
  await page.addScriptTag({ path: "scripts/article-click.js" });
  await page.addScriptTag({ path: "scripts/article-click.js" });
  const events = await page.evaluate(() => {
    const seen: unknown[] = [];
    window.addEventListener("shopifygeo:article-click", (e) =>
      seen.push((e as CustomEvent).detail),
    );
    document.addEventListener("click", (e) => e.preventDefault());
    document.querySelector("span")!.click();
    document.querySelectorAll("a")[1].click();
    document.querySelectorAll("a")[2].click();
    history.pushState({}, "", "/");
    document.querySelector("span")!.click();
    return seen;
  });
  expect(events).toEqual([
    {
      article: baseURL + "/blogs/style/chain",
      product: baseURL + "/products/cuban",
    },
  ]);
});
