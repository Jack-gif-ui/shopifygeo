import { test, expect } from "@playwright/test";
test("HeyIce offline guide, format keys, independent review and draft simulation", async ({
  page,
}) => {
  const requests: string[] = [];
  page.on("request", (r) => {
    if (r.method() === "POST" || r.url().includes("myshopify"))
      requests.push(r.url());
  });
  await page.goto("/heyice");
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await expect(button("打开样稿")).toHaveCount(3);
  if (process.env.SG_SHOTS)
    await page.screenshot({ path: "/private/tmp/sg-ice.png", fullPage: true });
  await button("打开对比指南").click();
  await expect(page.getByLabel("目标关键词")).toHaveValue(
    "Cuban link vs tennis chain",
  );
  await button("二级标题").focus();
  await page.keyboard.press("ArrowRight");
  await expect(button("三级标题")).toBeFocused();
  await expect(page.getByText("基础检查通过")).toBeVisible();
  const body = page.getByLabel("英文正文", { exact: true });
  const text = await body.inputValue();
  await body.fill(text + " solid gold");
  await expect(page.getByText(/商品资料未支持/)).toBeVisible();
  await body.fill(text);
  await button("文章预览").click();
  await expect(page.locator(".ice-reader a")).toHaveCount(2);
  await button("保存草稿").click();
  await button("提交审核").click();
  await button("确认审核通过").click();
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "确认" })
    .click();
  await button("模拟创建 Shopify 草稿").click();
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "确认" })
    .click();
  await expect(page.getByRole("status")).toContainText("没有写入");
  await page.reload();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: /文章管理/ }).click();
  await expect(page.locator(".ice-record")).toContainText("已模拟交付");
  await button("内容机会").click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  );
  if (process.env.SG_SHOTS)
    await page.screenshot({
      path: "/private/tmp/sg-ice-small.png",
      fullPage: true,
    });
  await button("打开样稿").nth(1).click();
  await expect(page.getByText("基础检查通过")).toBeVisible();
  await page.getByLabel("文章标题").fill("夏季嘻哈首饰搭配指南".repeat(12));
  await button("文章预览").click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  );
  expect(requests).toEqual([]);
});
