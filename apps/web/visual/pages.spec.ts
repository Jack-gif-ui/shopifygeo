import { expect, test, type Page, type TestInfo } from "@playwright/test";
import { randomUUID } from "node:crypto";

async function review(page: Page, info: TestInfo, name: string) {
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all(
      [...document.images]
        .filter((img) => img.loading !== "lazy")
        .map((img) => img.decode()),
    );
    await new Promise((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(resolve)),
    );
  });
  const path = info.outputPath(name + ".png");
  await page.screenshot({ path, fullPage: true, animations: "disabled" });
  await info.attach(name, { path, contentType: "image/png" });
  const issues = await page.evaluate(() => {
    const problems: string[] = [];
    const root = document.documentElement;
    if (root.scrollWidth > innerWidth + 1)
      problems.push("页面宽度 " + root.scrollWidth);
    const visible = (el: Element) =>
      el.getClientRects().length && el.checkVisibility();
    const targets =
      "h1,h2,.ov-kpi strong,.rs-stats strong,.ice-top a,.suggestions [role=tab],.suggestions fieldset input,.rs-tools input[placeholder^=YYYY],header[data-ui] button";
    for (const el of document.querySelectorAll<HTMLElement>(targets)) {
      if (!visible(el)) continue;
      const rect = el.getBoundingClientRect();
      const title = el.getAttribute("aria-label") || el.innerText.slice(0, 30);
      if (
        rect.left < -1 ||
        rect.right > innerWidth + 1 ||
        el.scrollWidth > el.clientWidth + 1
      )
        problems.push(title + " 截断或超出可视区");
      if (el instanceof HTMLInputElement && el.placeholder.startsWith("YYYY")) {
        const css = getComputedStyle(el);
        const ctx = document.createElement("canvas").getContext("2d")!;
        ctx.font = css.fontSize + " " + css.fontFamily;
        // Measure the border box. Text controls can report clientWidth without padding.
        const space =
          rect.width -
          [
            css.paddingLeft,
            css.paddingRight,
            css.borderLeftWidth,
            css.borderRightWidth,
          ].reduce((sum, value) => sum + parseFloat(value), 0);
        if (ctx.measureText(el.value || el.placeholder).width > space + 1)
          problems.push(title + " 日期显示空间不足");
      }
    }
    for (const button of document.querySelectorAll(".rs-grid .rs-trash")) {
      const area = button.closest(".rs-grid")!;
      const cell = button.closest("td")!;
      if (!visible(button)) continue;
      const right = button.getBoundingClientRect().right;
      if (
        right >
        Math.min(
          area.getBoundingClientRect().left + area.clientWidth,
          cell.getBoundingClientRect().right,
        ) +
          1
      )
        problems.push("搜索研究末列操作被裁切");
    }
    for (const group of document.querySelectorAll(
      ".ice-top,.ov-kpi,.ov-kpi > span:first-child,.sg-filters,.ov-cards,.rs-stats,header[data-ui]",
    )) {
      const boxes = [...group.children]
        .filter(visible)
        .map((el) => el.getBoundingClientRect());
      if (
        boxes.some((a, i) =>
          boxes
            .slice(i + 1)
            .some(
              (b) =>
                Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 &&
                Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1,
            ),
        )
      )
        problems.push(group.className + " 子元素相互遮挡");
    }
    return problems;
  });
  expect.soft(issues, name).toEqual([]);
}

test.beforeEach(async ({ page, baseURL }) => {
  await page.route("**/*", (route) =>
    new URL(route.request().url()).origin === baseURL
      ? route.continue()
      : route.abort(),
  );
  page.on("pageerror", (error) =>
    expect.soft(error.message, "页面发生未处理异常").toBe(""),
  );
});

const routes = [
  "/",
  "/demo",
  "/heyice",
  ...[
    "overview",
    "research",
    "suggestions",
    "audit",
    "commerce",
    "gsc",
    "impact",
    "competition",
    "value",
  ].map((key) => "/heyice/" + key),
];

for (const path of routes) {
  const name = path.split("/").pop() || "login";
  test(name, async ({ page }, info) => {
    const response = await page.goto(path);
    expect(response?.ok()).toBeTruthy();
    await expect(page.locator("h1:visible").first()).toBeVisible();
    if (name === "gsc" || name === "commerce")
      await expect(
        page.locator(".rs-tools input[placeholder^=YYYY]").first(),
      ).toHaveValue(/^\d{4}-\d{2}-\d{2}$/);
    if (name === "research")
      await expect(page.locator(".rs-grid .rs-trash").first()).toBeVisible();
    if (name === "overview")
      await expect(page.locator(".trend-chart svg")).toBeVisible();
    if (name === "suggestions")
      await expect(page.locator('[role="tab"]')).toHaveCount(4);
    await review(page, info, name);
    if (name === "gsc") {
      await page
        .getByLabel("截止日", { exact: true })
        .first()
        .press("ArrowDown");
      await expect(page.getByRole("grid").first()).toBeVisible();
      await review(page, info, "calendar");
      await page.keyboard.press("Escape");
      await expect(page.getByRole("grid")).toHaveCount(0);
    }
  });
}

if (process.env.SG_VISUAL_DATABASE_URL) {
  test("workspace", async ({ page }, info) => {
    const email = randomUUID() + "@example.test";
    await page.goto("/");
    await page.getByText("创建账号").click();
    await page.getByLabel("显示名称").fill("视觉验收");
    await page.getByLabel("邮箱地址").fill(email);
    await page.locator("#password").fill(randomUUID());
    await page.getByText("注册并登录").click();
    await expect(page.getByText("开始添加")).toBeVisible();
    await page.waitForLoadState("networkidle");
    await page.getByRole("button", { name: "开始添加" }).click();
    await page
      .getByRole("textbox", { name: "店铺名称", exact: true })
      .fill("上海设计工作室北美独立站旗舰店");
    await page
      .getByLabel("Shopify 永久域名")
      .fill("sg-visual-" + randomUUID() + ".myshopify.com");
    await page.getByText("保存并切换").click();
    await expect(page).toHaveURL(/store=/);
    await expect(page.locator(".shopname")).toContainText("上海设计工作室");
    await expect(page.locator(".store-entry")).toBeVisible();
    await page.waitForLoadState("networkidle");
    const menu = page.getByRole("navigation", { name: "工作区" });
    for (const [key, selector] of Object.entries({
      stores: ".store-entry",
      sources: "#settings-heading",
      overview: ".ov",
      research: ".rs",
      suggestions: ".suggestions",
    })) {
      if (key === "sources")
        await page.getByRole("link", { name: "管理连接" }).click();
      if (key === "overview")
        await menu.getByRole("button", { name: "经营总览" }).click();
      if (key === "research")
        await menu.getByRole("button", { name: "搜索研究" }).click();
      if (key === "suggestions") {
        await menu.getByRole("button", { name: "内容中心" }).click();
        await page
          .getByRole("button", { name: "优化建议", exact: true })
          .click();
      }
      await expect(page).toHaveURL(new RegExp("#" + key + "$"));
      await expect(page.locator(selector + ":visible").first()).toBeVisible();
      await review(page, info, "workspace-" + key);
      await page.getByRole("button", { name: "折叠侧栏" }).click();
      await expect(
        page.getByRole("button", { name: "展开侧栏" }),
      ).toBeVisible();
      await review(page, info, "compact-" + key);
      await page.getByRole("button", { name: "展开侧栏" }).click();
      await expect(
        page.getByRole("button", { name: "折叠侧栏" }),
      ).toBeVisible();
    }
  });
}
