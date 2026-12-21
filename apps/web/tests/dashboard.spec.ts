import { expect, test } from "@playwright/test";
test("overview, filters, channels, CSV download and dialog", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/demo");
  await expect(page.locator(".chart svg")).toBeVisible();
  expect(
    await page
      .locator(".spark path:last-child")
      .evaluateAll((items) =>
        items.every((el) => (el as SVGPathElement).getBBox().height <= 40),
      ),
  ).toBe(true);
  const number = page.locator(".metric strong").first();
  const old = await number.textContent();
  await page.getByLabel("时间范围").click();
  await page.getByRole("option", { name: "最近 7 天", exact: true }).click();
  await expect(number).not.toHaveText(old!);
  const download = page.waitForEvent("download");
  await page.getByText("导出报表").click();
  expect((await download).suggestedFilename()).toContain("demo");
  await page.getByText("曝光量", { exact: true }).click();
  await page.getByRole("button", { name: /ChatGPT/ }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText(
    "AI 引用监控",
  );
  await page.locator(".page-link").first().click();
  await expect(page.getByRole("dialog")).toContainText("模拟采样问题");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).not.toBeVisible();
  await page.getByText("搜索表现", { exact: true }).first().click();
  await expect(page.getByText("AI 点击占比")).toBeVisible();
  expect(errors).toEqual([]);
});
test("content planning persistence and deletion", async ({ page }) => {
  await page.goto("/demo#pages");
  await page.getByLabel("筛选页面").fill("Sienna");
  await page.locator(".page-link").click();
  await page.getByText("为此页面创建优化任务").click();
  await page.getByLabel("内容草稿").fill("Test outline");
  await page.getByText("保存到本机").click();
  await expect(page.locator(".task")).toContainText("Sienna");
  await page.reload();
  await page.locator(".task").click();
  await expect(page.getByLabel("内容草稿")).toHaveValue("Test outline");
  await page.getByText("删除任务").click();
  await page.getByText("确认删除").click();
  await expect(page.locator(".task")).toHaveCount(0);
});
test("CSV import stays separate from demo data", async ({ page }) => {
  await page.goto("/demo#sources");

  await page.locator("input[type=file]").setInputFiles({
    name: "Pages.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(
      "Top pages,Clicks,Impressions\nhttps://example.org/blog,5,30",
    ),
  });
  await expect(page.locator("tbody")).toContainText("example.org/blog");
  await expect(page.locator("tbody")).toContainText("16.67%");
  await page.getByText("数据概览").click();
  await expect(page.locator("tbody")).not.toContainText("example.org/blog");
});
test("mobile navigation and search", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/demo");
  await expect(page.locator(".chart svg")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  );
  await page.getByLabel("打开菜单").click();
  await page.getByRole("link", { name: "页面分析" }).click();
  await page.getByLabel("快速搜索").click();
  await page.getByLabel("搜索店铺页面").fill("Sienna");
  await page.getByRole("dialog").locator(".result").click();
  await expect(page.getByRole("dialog")).toContainText("Sienna");
});

test("responsive legends leave space for percentages", async ({ page }) => {
  await page.goto("/demo");
  await expect(page.locator(".chart svg")).toBeVisible();
  for (const width of [1440, 1280, 1024, 768, 390, 360]) {
    await page.setViewportSize({ width, height: 900 });
    expect(
      await page
        .locator(".distribution button")
        .evaluateAll((els) =>
          els.every(
            (el) =>
              el.querySelector(".provider")!.getBoundingClientRect().right <
              el.querySelector("b")!.getBoundingClientRect().left,
          ),
        ),
      String(width),
    ).toBe(true);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(width);
  }
});
