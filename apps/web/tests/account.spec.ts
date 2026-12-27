import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { config } from "dotenv";
import { Client } from "pg";
import { demosEnabled } from "../lib/demos";
config({ path: ".env.local", quiet: true });

test("demo routes and login links follow the build mode", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator('a[href="/demo"]')).toHaveCount(
    demosEnabled ? 2 : 0,
  );
  for (const route of [
    "/demo",
    "/heyice",
    "/heyice/audit",
    "/heyice/commerce",
    "/heyice/competition",
    "/heyice/gsc",
    "/heyice/impact",
    "/heyice/overview",
    "/heyice/research",
    "/heyice/suggestions",
    "/heyice/value",
  ]) {
    const response = await page.request.get(route, { maxRedirects: 0 });
    expect(response.status(), route).toBe(demosEnabled ? 200 : 404);
  }
});

test("registration, store isolation, session and draft lifecycle", async ({
  page,
  browser,
  baseURL,
}) => {
  const id = randomUUID(),
    email = id + "@example.test",
    otherEmail = "other-" + email,
    password = randomUUID();
  const base = baseURL!;
  const other = await browser.newContext({ baseURL: base });
  const db = new Client({ connectionString: process.env.DATABASE_URL });
  await db.connect();
  try {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto("/");
    if (process.env.SG_SHOTS)
      await page.screenshot({ path: "/private/tmp/sg-login.png" });
    await expect(
      page.getByRole("heading", { name: "登录工作台" }),
    ).toBeVisible();
    await page.getByText("创建账号").click();
    await page.getByLabel("显示名称").fill("My Studio");
    await page.getByLabel("邮箱地址").fill(email);
    await page.locator("#password").fill(password);
    await page.getByText("注册并登录").click();
    await expect(page.getByText("开始添加")).toBeVisible();
    async function add(name: string, domain: string) {
      await page.getByRole("button", { name: "添加店铺", exact: true }).click();
      await page
        .getByRole("textbox", { name: "店铺名称", exact: true })
        .fill(name);
      await page.getByLabel("Shopify 永久域名").fill(domain);
      await page.getByText("保存并切换").click();
      await expect(page.locator(".shopname")).toContainText(name);
    }
    await add("Australia", "sg-demo-au.myshopify.com");
    const first = new URL(page.url()).searchParams.get("store")!;
    if (process.env.SG_LOCAL_HTTPS === "1") {
      const cookies = await page.context().cookies();
      expect(cookies.some((c) => c.httpOnly && c.secure)).toBe(true);
      const response = await page.request.post("/api/shops", {
        headers: { Origin: base },
        data: { action: "connect", id: first },
      });
      expect(response.status()).toBe(200);
      const url = new URL((await response.json()).url);
      expect(url.origin).toBe("https://sg-demo-au.myshopify.com");
      expect(url.searchParams.get("redirect_uri")).toBe(
        base + "/api/shopify/callback",
      );
      expect(url.searchParams.get("scope")).toBe("read_products,read_content");
      expect(
        url.searchParams.get("client_id") === process.env.SHOPIFY_CLIENT_ID,
      ).toBe(true);
      const badCallback = await page.request.get(
        "/api/shopify/callback?code=invalid",
        { maxRedirects: 0 },
      );
      expect(badCallback.status()).toBe(303);
      expect(badCallback.headers().location).toBe(base + "/?oauth=invalid");
    }
    const preview = page.locator('a[href="/demo"]');
    await expect(preview).toHaveCount(demosEnabled ? 1 : 0);
    const rail = page.getByRole("navigation", { name: "工作区" });
    await expect(rail.getByRole("button")).toHaveCount(7);
    await expect(rail.getByText("经营总览")).toBeVisible();
    await expect(rail).not.toContainText("数据源连接");
    await expect(page.locator(".connection-badges .badge")).toHaveText([
      "Shopify 未连接",
      "GSC 未连接",
      "GA4 未连接",
    ]);
    const filters = page.getByRole("group", {
      name: "按 Shopify 授权状态筛选",
    });
    const authorized = filters.getByRole("button", { name: /已授权/ });
    await authorized.focus();
    await page.keyboard.press("Enter");
    await expect(authorized).toHaveAttribute("aria-pressed", "true");
    await expect(page).toHaveURL(/shopify=connected#stores$/);
    await page.reload();
    await expect(authorized).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator(".store-entry")).toHaveCount(0);
    await page.getByRole("button", { name: "查看全部店铺" }).click();
    await expect(page.locator(".store-entry")).toHaveCount(1);
    await filters.getByRole("button", { name: /待授权/ }).click();
    await expect(page.locator(".store-entry")).toContainText("Australia");
    await page.goBack();
    await expect(
      filters.getByRole("button", { name: /全部店铺/ }),
    ).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("link", { name: "跳到主要内容" }).focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("main")).toBeFocused();
    await rail.getByText("搜索研究").click();
    await page.getByRole("button", { name: "GSC 深度分析" }).click();
    await expect(page).toHaveURL(/#gsc$/);
    await expect(page.locator(".gsc")).toContainText("尚未绑定");
    await expect(page.locator('a[href="/heyice/gsc"]')).toHaveCount(
      demosEnabled ? 1 : 0,
    );
    await expect(rail.getByText("搜索研究")).toHaveAttribute(
      "aria-current",
      "page",
    );
    await rail.getByText("站点诊断").click();
    await page.getByRole("button", { name: "技术审计", exact: true }).click();
    await expect(page).toHaveURL(/#audit$/);
    if (!demosEnabled)
      await expect(page.locator('a[href^="/heyice"]')).toHaveCount(0);
    await expect(rail.getByText("站点诊断")).toHaveAttribute(
      "aria-current",
      "page",
    );
    await page.goBack();
    await expect(
      page.getByRole("button", { name: "页面诊断", exact: true }),
    ).toHaveAttribute("aria-current", "page");
    await rail.getByText("内容中心").click();
    await page.getByRole("button", { name: "优化建议", exact: true }).click();
    await expect(page.locator(".suggestions")).toContainText(
      "请先连接 Shopify 店铺",
    );
    await page.getByRole("button", { name: "文章复盘" }).click();
    await expect(page).toHaveURL(/#impact$/);
    await page.getByRole("button", { name: "内容计划" }).click();
    await page.getByText("新建任务").click();
    await page.getByLabel("任务标题").fill("Hidden draft");
    await page.getByText("保存到店铺").click();
    await expect(page.locator(".task")).toContainText("Hidden draft");
    await page.reload();
    await expect(page.locator(".task")).toContainText("Hidden draft");
    await page.getByRole("button", { name: "店铺管理" }).click();
    await add("Canada", "sg-demo-ca.myshopify.com");
    await rail.getByText("内容中心").click();
    await page.getByRole("button", { name: "内容计划" }).click();
    await expect(page.locator(".task")).toHaveCount(0);
    await page.getByRole("button", { name: "店铺管理" }).click();
    await page.locator(".store-entry").first().getByText("管理连接").click();
    await expect(
      page.getByRole("heading", { name: "Australia" }),
    ).toBeVisible();
    await expect(page.locator(".directory")).toHaveCount(0);
    const settings = page.getByRole("navigation", { name: "店铺设置" });
    await expect(
      settings.getByRole("link", { name: "数据连接" }),
    ).toHaveAttribute("aria-current", "page");
    for (const width of [1280, 1440, 1920]) {
      await page.setViewportSize({ width, height: 900 });
      for (const name of ["折叠侧栏", "展开侧栏"]) {
        await page.getByRole("button", { name }).click();
        await expect(preview).toHaveCount(demosEnabled ? 1 : 0);
        await expect(
          rail.getByRole("button", { name: "店铺管理" }),
        ).toBeVisible();
        await expect
          .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
          .toBe(width);
        const table = page.getByRole("table", { name: "本店数据源" });
        await expect(table.getByRole("row")).toHaveCount(4);
        expect(
          await table.evaluate(
            (el) => el.scrollWidth <= el.parentElement!.clientWidth,
          ),
        ).toBe(true);
      }
    }
    await page.keyboard.press("Control+k");
    const search = page.getByRole("dialog", { name: "快速搜索" });
    await search.getByRole("combobox").fill("服务配置");
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/#services$/);
    await page.goBack();
    await expect(page).toHaveURL(/#sources$/);
    await page.keyboard.press("Meta+k");
    await expect(search).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(search).toBeHidden();
    await settings.getByRole("link", { name: "数据预览" }).click();
    await expect(page.getByText("Shopify · 只读预览")).toBeVisible();
    await page.goBack();
    await expect(page).toHaveURL(/#sources$/);
    await expect(
      page.getByRole("button", { name: "授权 Shopify", exact: true }).first(),
    ).toBeVisible();
    await expect(rail.getByText("店铺管理")).toHaveAttribute(
      "aria-current",
      "page",
    );
    await page.getByRole("link", { name: "返回店铺列表" }).click();
    await expect(page.locator("#manage-current-store")).toBeFocused();
    await expect(
      page.getByRole("navigation", { name: "店铺设置" }),
    ).toHaveCount(0);
    await expect(page.locator(".shopname")).toContainText("Australia");
    await page.locator(".store-entry").first().getByText("改名").click();
    await page
      .getByRole("textbox", { name: "店铺名称", exact: true })
      .fill("Summer AU");
    await page.getByText("保存名称").click();
    await expect(page.locator(".shopname")).toContainText("Summer AU");
    if (process.env.SG_SHOTS)
      await page.screenshot({ path: "/private/tmp/sg-stores.png" });
    await page.setViewportSize({ width: 390, height: 844 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(390);
    if (process.env.SG_SHOTS)
      await page.screenshot({ path: "/private/tmp/sg-narrow.png" });
    await page.setViewportSize({ width: 1280, height: 810 });
    const post = (path: string, data: object) =>
      other.request.post(path, { headers: { Origin: base }, data });
    expect(
      (
        await post("/api/shops", { action: "rename", id: first, name: "Other" })
      ).status(),
    ).toBe(401);
    const created = await post("/api/auth/sign-up/email", {
      email: otherEmail,
      password,
      name: "Another Studio",
    });
    expect(created.ok()).toBe(true);
    expect(
      (
        await post("/api/shops", { action: "rename", id: first, name: "Other" })
      ).status(),
    ).toBe(404);
    for (const action of [
      "read",
      "save",
      "profile",
      "generate",
      "blogs",
      "review",
      "approve",
      "send",
    ])
      expect((await post("/api/studio", { id: first, action })).status()).toBe(
        404,
      );
    for (const action of [
      "read",
      "add",
      "drop",
      "follow",
      "unfollow",
      "import",
      "sample",
    ])
      expect(
        (await post("/api/research", { id: first, action })).status(),
      ).toBe(404);
    for (const action of ["read", "mark", "remove"])
      expect((await post("/api/impact", { id: first, action })).status()).toBe(
        404,
      );
    for (const action of ["read", "plan"])
      expect(
        (
          await post("/api/suggestions", { id: first, action, confirm: true })
        ).status(),
      ).toBe(404);
    for (const action of ["read", "sync"])
      expect(
        (await post("/api/gsc", { id: first, action, confirm: true })).status(),
      ).toBe(404);
    for (const action of ["read", "scan", "inspect"])
      expect(
        (
          await post("/api/audit", { id: first, action, confirm: true })
        ).status(),
      ).toBe(404);
    for (const action of [
      "read",
      "configure",
      "settings",
      "refresh",
      "reviews",
      "detail",
      "reviewed",
    ])
      expect(
        (await post("/api/operations", { id: first, action })).status(),
      ).toBe(404);
    expect((await post("/api/overview", { id: first })).status()).toBe(404);
    expect((await post("/api/shopify", { id: first })).status()).toBe(404);
    expect(
      (await post("/api/shops", { action: "connect", id: first })).status(),
    ).toBe(404);
    for (const action of ["value", "competition", "cost", "import", "clear"]) {
      expect(
        (
          await post("/api/insights", {
            id: first,
            action,
            days: 7,
            end: "2025-05-10",
          })
        ).status(),
      ).toBe(404);
    }
    for (const action of [
      "read",
      "connect",
      "commerce",
      "commerceSync",
      "options",
      "select",
      "sync",
      "disconnect",
      "schedule",
    ]) {
      expect((await post("/api/traffic", { action, id: first })).status()).toBe(
        404,
      );
    }
    for (const action of [
      "read",
      "sync",
      "record",
      "removeSample",
      "import",
      "removeReport",
      "googleConnect",
      "googleDisconnect",
      "googleSync",
    ]) {
      expect((await post("/api/catalog", { action, id: first })).status()).toBe(
        404,
      );
    }
    for (const action of [
      "read",
      "create",
      "run",
      "record",
      "schedule",
      "deleteManual",
      "remove",
    ]) {
      expect((await post("/api/monitor", { id: first, action })).status()).toBe(
        404,
      );
    }
    const otherPage = await other.newPage();
    await otherPage.goto("/?store=" + first);
    await expect(otherPage.getByText("开始添加")).toBeVisible();
    expect(await otherPage.content()).not.toContain("Hidden draft");
    await page.getByRole("button", { name: "账号菜单" }).click();
    await page.getByRole("menuitem", { name: "退出", exact: true }).click();
    await expect(page.locator("#password")).toBeVisible();
    await page.getByLabel("邮箱地址").fill(email);
    await page.locator("#password").fill(password);
    await page.getByRole("button", { name: "登录", exact: true }).click();
    await expect(page.locator(".shopname")).toContainText("Summer AU");
    await page.goto("/");
    await expect(page.locator(".ov")).toContainText("请先连接 Shopify 店铺");
    await expect(rail.getByText("经营总览")).toHaveAttribute(
      "aria-current",
      "page",
    );
    await page.locator(".ov").getByText("管理连接").click();
    await expect(page).toHaveURL(/#sources$/);
    await rail.getByText("店铺管理").click();
    await page.getByLabel("移除 Canada").click();
    await page.locator("#confirm").fill("sg-demo-ca.myshopify.com");
    await page.getByText("确认移除").click();
    await expect(page.locator(".store-entry")).toHaveCount(1);
    expect(errors).toEqual([]);
  } finally {
    await other.close();
    await db.query('DELETE FROM "User" WHERE email = ANY($1::text[])', [
      [email, otherEmail],
    ]);
    await db.end();
  }
});
