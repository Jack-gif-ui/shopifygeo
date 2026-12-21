import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { config } from "dotenv";
import { Client } from "pg";
import { recent } from "../lib/traffic";
config({ path: ".env.local", quiet: true });
test("traffic center, scoped dates, keyboard table, CSV, task and mobile", async ({
  page,
  baseURL,
}) => {
  const email = randomUUID() + "@example.test";
  const db = new Client({ connectionString: process.env.DATABASE_URL });
  await db.connect();
  const post = (path: string, data: object) =>
    page.request.post(path, { headers: { Origin: baseURL! }, data });
  try {
    expect(
      (
        await post("/api/auth/sign-up/email", {
          email,
          password: randomUUID(),
          name: "Test attribution",
        })
      ).ok(),
    ).toBeTruthy();
    const domain = randomUUID() + ".myshopify.com",
      origin = "https://" + domain;
    const {
      shop: { id },
    } = await (
      await post("/api/shops", { action: "add", name: "测试店铺", domain })
    ).json();
    const url = origin + "/item",
      property = "properties/123",
      site = origin + "/";
    expect(
      (
        await post("/api/traffic", {
          id,
          action: "read",
          start: "2025-01-01",
          end: "2025-02-01",
        })
      ).status(),
    ).toBe(400);
    await db.query(
      'UPDATE "Shop" SET "connectedAt"=NOW(),"storefront"=$2,"googleSite"=$3,"analyticsProperty"=$4 WHERE id=$1',
      [id, origin, site, property],
    );
    await db.query(
      'INSERT INTO "CatalogPage" ("shopId",gid,kind,title,url,availability,"metaTitle","metaDescription","textLength",excerpt,"sourceUpdatedAt",aliases) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,0,$9,$10,$11)',
      [
        id,
        "p",
        "商品",
        "夏季亚麻连衣裙".repeat(12),
        url,
        "有店铺网址",
        "",
        "",
        "",
        "2025-11-11",
        [],
      ],
    );
    const entry = { clicks: 37, impressions: 370, position: 4.25 };
    for (const [kind, payload] of Object.entries({
      overall: {
        pages: [{ url, ...entry }],
        queries: [{ term: "summer linen", ...entry }],
      },
      generativeAi: { pages: [{ url, clicks: 0, impressions: 22 }] },
      ga4: {
        visits: [
          {
            url,
            source: "chatgpt.com",
            medium: "referral",
            sessions: 12,
            engaged: 5,
            events: 2,
            purchases: 1,
            revenue: 42,
          },
        ],
        currency: "USD",
        users: 8,
      },
    })) {
      await db.query(
        'INSERT INTO "TrafficDay" ("shopId",kind,property,day,payload,"updatedAt") VALUES($1,$2,$3,$4,$5,NOW())',
        [
          id,
          kind,
          origin + "|" + (kind === "ga4" ? property : site),
          recent().end,
          JSON.stringify(payload),
        ],
      );
    }
    await page.goto("/?store=" + id + "#traffic");
    const tr = page.locator(".traffic");
    await expect(tr.locator(".tr-kpis strong")).toHaveText([
      "37",
      "0",
      "12",
      "USD 42",
    ]);
    if (process.env.SG_SHOTS)
      await page.screenshot({ path: "/private/tmp/sg-traffic.png" });
    const startField = tr.getByLabel("开始日期", { exact: true });
    const original = await startField.inputValue();
    await startField.press("ArrowDown");
    const calendar = page.getByRole("dialog", { name: "开始日期日历" });
    await expect(
      calendar.locator('[aria-selected="true"] button'),
    ).toBeFocused();
    await page.keyboard.press("ArrowLeft");
    await page.keyboard.press("Enter");
    await expect(calendar).toBeHidden();
    await expect(startField).not.toHaveValue(original);
    await startField.fill("2025-02-30");
    await expect(startField).toHaveJSProperty(
      "validationMessage",
      "请输入有效日期，例如 2025-01-31",
    );
    await startField.fill("2999-01-01");
    await expect
      .poll(() =>
        startField.evaluate((el) => (el as HTMLInputElement).validationMessage),
      )
      .toMatch(/不能晚于/);
    await startField.fill(original);
    await tr.getByText("查看来源", { exact: true }).click();
    await expect(tr.getByText("当前落地页")).toBeVisible();
    await expect(tr.locator("tbody")).toContainText("ChatGPT");
    await tr.getByText("查看全店来源").click();
    await expect(
      tr.getByRole("button", { name: "流量来源", exact: true }),
    ).toHaveAttribute("aria-pressed", "true");
    await expect(tr.getByText("当前落地页")).toHaveCount(0);
    await expect(tr.locator("tbody")).toContainText("ChatGPT");
    await tr.getByText("搜索关键词", { exact: true }).click();
    await expect(tr.locator("tbody")).toContainText("summer linen");
    const downloading = page.waitForEvent("download");
    await tr.getByText("导出 CSV").click();
    expect((await downloading).suggestedFilename()).toContain("搜索关键词");
    await tr.getByText("每日明细", { exact: true }).click();
    await tr.getByText("近 7 天", { exact: true }).click();
    await expect(tr.locator("tbody tr")).toHaveCount(7);
    await page.setViewportSize({ width: 390, height: 844 });
    await tr.getByText("页面效果", { exact: true }).click();
    const table = tr.getByRole("region", { name: "页面效果" });
    await table.focus();
    await page.keyboard.press("ArrowRight");
    await expect
      .poll(() => table.evaluate((e) => e.scrollLeft))
      .toBeGreaterThan(0);
    await expect(
      tr.getByRole("heading", { name: "Google 数据源" }),
    ).toHaveCount(0);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(390);
    if (process.env.SG_SHOTS)
      await page.screenshot({
        path: "/private/tmp/sg-traffic-small.png",
        fullPage: true,
      });
    await tr.getByText("创建优化任务").click();
    await expect(page.getByLabel("内容草稿")).toHaveValue(/可识别 AI 会话 12/);
    await page.keyboard.press("Escape");
    await page.goto("/?store=" + id + "#audit");
    const audit = page.locator(".au");
    await expect(
      audit.getByRole("button", { name: "开始审计" }),
    ).toBeDisabled();
    await db.query(
      `UPDATE "Shop" SET "catalogAt"=NOW(),"shopifyId"=$2 WHERE id=$1`,
      [id, randomUUID()],
    );
    const sample = {
      batch: 1,
      total: 1,
      robots: "test",
      pages: [
        {
          kind: "首页",
          title: "选购指南".repeat(30),
          url: origin + "/",
          status: 404,
          failure: "",
          redirect: "",
          depth: null,
          robotBlocked: false,
          facts: null,
          incoming: [],
        },
      ],
    };
    await db.query(
      `INSERT INTO "AuditRun" (id,"shopId",origin,report) VALUES ($1,$2,$3,$4)`,
      [randomUUID(), id, origin, JSON.stringify(sample)],
    );
    await page.reload();
    await expect(audit.getByRole("button", { name: "开始审计" })).toBeEnabled();
    await expect(
      audit.getByRole("button", { name: "查询 Google 索引" }),
    ).toBeDisabled();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(390);
    await expect(audit).toContainText("本页指向 · 暂无可用样本");
    await audit.getByRole("button", { name: "创建修复任务" }).click();
    await expect(page.getByLabel("内容草稿")).toHaveValue(/HTTP 404/);
    await page.keyboard.press("Escape");
    await page.goto("/?store=" + id + "#impact");
    const impact = page.locator(".im");
    await expect(impact.getByText("暂无可复盘的已发布文章")).toBeVisible();
    await db.query(
      `INSERT INTO "CatalogPage" ("shopId",gid,kind,title,url,availability,"metaTitle","metaDescription","textLength",excerpt,"sourceUpdatedAt",aliases,"publishedAt") VALUES ($1,'article','博客文章',$2,$3,'已发布','','',0,'','2025-01-01','{}','2025-01-01T00:00:00Z')`,
      [id, "选购指南".repeat(30), origin + "/blogs/style/guide"],
    );
    await page.reload();
    await impact.getByText("记录改版日期").click();
    await impact.getByLabel("改版日").fill("2025-02-14");
    await impact.getByLabel("改版说明").fill("更新尺寸对照");
    await impact.getByRole("button", { name: "保存记录" }).click();
    await expect(impact.locator(".im-periods")).toContainText("2025-02-15");
    await page.reload();
    await expect(impact.getByLabel("复盘事件")).toContainText("更新尺寸对照");
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(390);
    await impact.getByRole("button", { name: "创建优化任务" }).click();
    await expect(page.getByLabel("内容草稿")).toHaveValue(/更新尺寸对照/);
    await page.keyboard.press("Escape");
    await impact.getByRole("button", { name: "移除记录" }).click();
    await page
      .getByRole("alertdialog")
      .getByRole("button", { name: "确认" })
      .click();
    await expect(impact.getByLabel("复盘事件")).toContainText("发布后连续两期");
    await page.goto("/?store=" + id + "#research");
    const rs = page.locator(".rs");
    await rs.getByRole("button", { name: /summer linen/ }).click();
    await expect(rs.locator("tbody")).toContainText("370");
    await rs.getByRole("button", { name: "summer linen", exact: true }).click();
    await expect(
      rs.getByRole("button", { name: "查询 Google" }),
    ).toBeDisabled();
    await rs.getByText("手动录入排名 CSV", { exact: true }).click();
    await rs
      .getByLabel("排名数据")
      .fill(
        "1," +
          "中文长标题".repeat(40) +
          ",https://brand.example/guide\n5,Shop," +
          url,
      );
    await rs.getByRole("button", { name: "保存快照" }).click();
    await expect(rs.getByText("本店 #5", { exact: true })).toBeVisible();
    await rs.getByRole("button", { name: "＋ 跟踪", exact: true }).click();
    await expect(rs.getByRole("status")).toContainText("已添加竞品");
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(390);
    await page.reload();
    await rs.getByRole("button", { name: "竞品对比" }).click();
    await expect(
      rs.getByRole("region", { name: "关键词竞争矩阵" }),
    ).toContainText("brand.example");
    await rs.getByRole("button", { name: "summer linen", exact: true }).click();
    await rs.getByRole("button", { name: "用最新结果写大纲" }).click();
    await expect(page.getByLabel("目标关键词")).toHaveValue("summer linen");
    await page.reload();
    const center = page.locator(".ice");
    await expect(center.getByText("商品指南")).toBeVisible();
    await expect(center.locator(".ice-idea")).not.toContainText(["Cuban Link"]);
    await center
      .locator(".ice-idea")
      .filter({ hasText: "商品指南" })
      .getByRole("button", { name: "开始写作" })
      .click();
    await expect(
      center.locator(".ice-product").getByRole("checkbox"),
    ).toBeChecked();
    await center.getByRole("button", { name: "保存草稿" }).click();
    await expect(center.getByRole("status")).toContainText("已保存");
    await page.reload();
    await center.getByRole("button", { name: /文章管理/ }).click();
    await expect(center.locator(".ice-record")).toContainText("夏季亚麻连衣裙");
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(390);
    // Disconnect last so other modules can still read the original resource's history.
    await page.goto("/?store=" + id + "#traffic");
    await expect(tr.locator(".tr-kpis")).toBeVisible();
    const callback = await page.request.get(
      "/api/google/callback?state=t_invalid",
      { maxRedirects: 0 },
    );
    expect(callback.status()).toBe(303);
    expect(new URL(callback.headers().location).hash).toBe("#sources");
    await db.query(
      'UPDATE "Shop" SET "googleBox"=$2,"googleAccount"=$3 WHERE id=$1',
      [id, "mock-google-box-private", "qa@example.test"],
    );
    await tr.getByRole("link", { name: "管理数据源" }).click();
    await expect(page).toHaveURL(/#sources$/);
    await expect(
      page.getByRole("heading", { name: "Google 数据源" }),
    ).toBeVisible();
    await expect(
      page
        .getByRole("table", { name: "本店数据源" })
        .locator("[data-slot=badge]"),
    ).toHaveCount(3);
    await expect(
      page
        .getByRole("table", { name: "本店数据源" })
        .locator("[data-slot=badge]")
        .first(),
    ).toHaveText("已连接");
    await expect(
      page
        .getByRole("row")
        .filter({ hasText: /Google Search Console|Google Analytics 4/ })
        .locator("[data-slot=badge]"),
    ).toHaveText([/已连接|待配置/, /已连接|待配置/]);
    const inspector = page.getByRole("dialog", { name: "数据源详情" });
    const gaSource = page.getByRole("button", {
      name: "Google Analytics 4 详情",
    });
    await gaSource.press("Enter");
    await expect(inspector).toContainText("Google Analytics 4");
    await expect(inspector).toContainText("qa@example.test");
    await page.keyboard.press("Escape");
    await expect(gaSource).toBeFocused();
    await page.getByRole("button", { name: "Shopify 详情" }).click();
    await expect(inspector).toContainText(domain);
    await expect(inspector).not.toContainText("qa@example.test");
    await inspector.getByRole("button", { name: "关闭" }).click();
    await expect(inspector).toBeHidden();
    const choose = page.getByRole("button", { name: "选择数据资源" });
    if (await choose.isEnabled()) {
      await page.route(
        "**/api/traffic",
        async (route) => {
          if (route.request().postDataJSON().action !== "options")
            return route.continue();
          await route.fulfill({
            json: {
              search: [{ label: site, value: site }],
              ga: [{ label: "测试 GA4", value: property }],
            },
          });
        },
        { times: 1 },
      );
      await choose.click();
      const siteField = page.getByRole("combobox", {
        name: "Search Console 站点",
      });
      await expect(siteField).toBeFocused();
      await siteField.click();
      await page.getByRole("option", { name: "暂不接入", exact: true }).click();
      await page.getByRole("button", { name: "取消", exact: true }).click();
      await expect(choose).toBeFocused();
      await expect(
        page.getByRole("row").filter({ hasText: "Google Search Console" }),
      ).toContainText(site);
    }
    await expect(
      page.getByRole("region", { name: "数据源设置" }).locator("summary"),
    ).toHaveCount(0);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(390);
    await page.reload();
    await expect(
      page.getByRole("heading", { name: "Google 数据源" }),
    ).toBeVisible();
    expect(await page.content()).not.toContain("mock-google-box-private");
    await db.query(
      'INSERT INTO "GscSlice" ("shopId",property,day,kind,limited,payload,"updatedAt") VALUES ($1,$2,$3,$4,false,$5,NOW())',
      [
        id,
        origin + "|" + site,
        recent().end,
        "pages",
        JSON.stringify([{ ...entry, url, country: "USA", device: "MOBILE" }]),
      ],
    );
    await page.goto("/?store=" + id + "#gsc");
    const gsc = page.locator(".gsc");
    await expect(gsc).toContainText("夏季亚麻连衣裙");
    await gsc.getByText("回填历史明细", { exact: true }).click();
    await expect(
      gsc.getByText(/开始回填|服务端 Google OAuth 配置不完整/),
    ).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(390);
    const start = gsc.getByRole("button", { name: "开始回填" });
    if (await start.isVisible()) {
      let attempts = 0;
      await page.route("**/api/gsc", async (route) => {
        const b = route.request().postDataJSON();
        if (b.action !== "sync") return route.continue();
        attempts++;
        expect(b.site).toBe(site);
        expect(b.day).toBe(recent().end);
        expect(b.force).toBe(false);
        expect(b.confirm).toBe(true);
        await route.fulfill({ json: { skipped: false } });
      });
      await gsc.getByRole("combobox", { name: "回填范围" }).click();
      await page.getByRole("option", { name: "1 天", exact: true }).click();
      await start.click();
      await page
        .getByRole("alertdialog")
        .getByRole("button", { name: "取消" })
        .click();
      expect(attempts).toBe(0);
      await start.click();
      await page
        .getByRole("alertdialog")
        .getByRole("button", { name: "确认" })
        .click();
      await expect(gsc.getByRole("status")).toContainText("回填完成");
      expect(attempts).toBe(1);
      await page.unroute("**/api/gsc");
    }
    await gsc.getByRole("button", { name: "创建任务" }).click();
    await expect(page.getByLabel("内容草稿")).toHaveValue(/曝光 370/);
    await page.keyboard.press("Escape");
    await page.goto("/?store=" + id + "#commerce");
    const commerce = page.locator(".commerce");
    await expect(commerce).toContainText("夏季亚麻连衣裙");
    await expect(commerce.locator(".rs-stats strong")).toHaveText([
      "USD 42",
      "—",
      "USD 3.5",
    ]);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(390);
    expect(
      (
        await post("/api/traffic", {
          id,
          action: "commerceSync",
          confirm: false,
          origin,
          property,
        })
      ).status(),
    ).toBe(400);
    expect(
      (
        await post("/api/traffic", { id, action: "commerce", days: 900 })
      ).status(),
    ).toBe(400);
    await commerce.getByRole("button", { name: "创建任务" }).click();
    await expect(page.getByLabel("内容草稿")).toHaveValue(/USD 42/);
    await page.keyboard.press("Escape");
    expect((await post("/api/overview", { id, days: 99 })).status()).toBe(400);
    await page.goto("/?store=" + id);
    const ov = page.locator(".ov");
    await expect(ov.locator(".ov-kpi strong")).toHaveText([
      "37",
      "12",
      "—",
      "USD 42",
    ]);
    await expect(ov.locator(".ov-value b")).toHaveText(["0", "12", "—"]);
    await expect(ov).toContainText("数据不全");
    await expect(ov).not.toContainText("HeyIce · 模拟数据");
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(390);
    if (process.env.SG_SHOTS)
      await page.screenshot({
        path: "/private/tmp/sg94-real.png",
        fullPage: true,
      });
    const pulse = page.getByRole("region", { name: "经营提醒与周报" });
    await pulse.locator("summary").first().click();
    await expect(pulse).toContainText("HTTP 404");
    await test.step("店铺切换弹窗反复开关后，经营提醒仍然只有一份且保留展开状态", async () => {
      const dialog = page.getByRole("dialog", { name: "切换店铺" });
      const reminders = page.locator('section[aria-label="经营提醒与周报"]');
      for (const width of [1440, 1440, 390]) {
        await page.setViewportSize({ width, height: 844 });
        if (width === 390)
          await page.getByRole("button", { name: "打开菜单" }).click();
        await page.getByRole("button", { name: "切换店铺" }).click();
        await expect(dialog).toBeVisible();
        await expect(reminders).toHaveCount(1);
        if (width === 390)
          await dialog.getByRole("button", { name: "关闭" }).click();
        else await page.keyboard.press("Escape");
        await expect(dialog).toBeHidden();
        await expect(reminders).toHaveCount(1);
        await expect(pulse.locator("details").first()).toHaveAttribute(
          "open",
          "",
        );
        await expect(ov).toHaveCount(1);
      }
    });
    await pulse.getByRole("button", { name: "创建优化任务" }).first().click();
    await expect(page.getByLabel("内容草稿")).toHaveValue(/HTTP 404/);
    await page.keyboard.press("Escape");
    await ov.locator(".ov-item").first().click();
    await expect(page.getByRole("searchbox")).not.toHaveValue("");
    await expect(
      page.locator('section[aria-label="经营提醒与周报"]'),
    ).toHaveCount(0);
    const sg = page.locator(".suggestions");
    await expect(sg.locator("article")).toContainText("选购指南");
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(390);
    await sg.getByRole("button", { name: "加入内容计划", exact: true }).click();
    await page
      .getByRole("alertdialog")
      .getByRole("button", { name: "取消" })
      .click();
    await expect(sg.getByRole("checkbox")).not.toBeChecked();
    await sg.getByRole("button", { name: "加入内容计划", exact: true }).click();
    await page
      .getByRole("alertdialog")
      .getByRole("button", { name: "确认" })
      .click();
    await sg.getByRole("button", { name: /查看任务/ }).click();
    await expect(page.getByLabel("内容草稿")).toHaveValue(/HTTP 404/);
    await expect(page.getByLabel(/关联页面/)).not.toBeEditable();
    await page.getByLabel("任务标题").fill("修复 404 测试");
    await page.getByRole("button", { name: "保存到店铺" }).click();
    await expect(page.locator(".task")).toContainText("修复 404 测试");
    await page.goto("/?store=" + id + "#overview");
    await expect(ov.locator(".ov-item")).toContainText("待处理");
    await page.goto("/?store=" + id + "#suggestions");
    await expect(sg.getByRole("button", { name: /查看任务/ })).toBeVisible();
    await page.goto("/?store=" + id + "#sources");
    const settings = page.getByRole("navigation", { name: "店铺设置" });
    await settings.getByRole("link", { name: "预警通知" }).click();
    await page.getByLabel("上期最低点击").fill("45");
    const toggle = page.getByRole("switch", { name: "关键词跌出前十" });
    await expect(toggle).toBeChecked();
    await toggle.press("Space");
    await expect(toggle).not.toBeChecked();
    await settings.getByRole("link", { name: "数据核对" }).click();
    await expect(page.locator(".recon")).toBeVisible();
    await page.goBack();
    await expect(page.getByLabel("上期最低点击")).toHaveValue("45");
    await page.getByRole("button", { name: "保存预警设置" }).click();
    await expect(page.getByText(/规则已保存/)).toBeVisible();
    await page.reload();
    await expect(page).toHaveURL(/#alerts$/);
    await expect(page.getByLabel("上期最低点击")).toHaveValue("45");
    await expect(page.getByLabel("关键词跌出前十")).not.toBeChecked();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(390);
    if (process.env.SG_SHOTS)
      await page.screenshot({
        path: "/private/tmp/sg95-settings.png",
        fullPage: true,
      });
    await page.goto("/?store=" + id + "#plan");
    await page.locator(".task").first().click();
    await page.getByRole("combobox", { name: "状态", exact: true }).click();
    await page.getByRole("option", { name: "已完成", exact: true }).click();
    await page.getByRole("button", { name: "保存到店铺" }).click();
    await expect(page.locator(".task").first()).toContainText("已完成");
    await page.getByRole("button", { name: "效果复查" }).click();
    const reviews = page.getByRole("region", { name: "任务效果复查" });
    await expect(reviews.locator("article button")).toHaveCount(3);
    await reviews.locator("article button").first().click();
    await expect(reviews).toContainText("完成当天保存的基准");
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(390);
    await page.goto("/?store=" + id + "#sources");
    await settings.getByRole("link", { name: "服务配置" }).click();
    await expect(page.getByText("自动采样、搜索与写作设置")).toBeVisible();
    const serviceList = page.getByRole("group", { name: "选择服务" });
    await serviceList.getByRole("button", { name: /搜索研究/ }).focus();
    await page.keyboard.press("Enter");
    await expect(page.locator(".service-info")).toContainText(
      "SERP_DAILY_LIMIT",
    );
    await settings.getByRole("link", { name: "数据预览" }).click();
    await expect(
      page.locator(".data-preview").getByText("导入网页报表"),
    ).toBeVisible();
    await settings.getByRole("link", { name: "服务配置" }).click();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(390);
    if (process.env.SG_SHOTS)
      await page.screenshot({
        path: "/private/tmp/sg-settings.png",
        fullPage: true,
      });
    await settings.getByRole("link", { name: "数据连接" }).click();
    await page.getByRole("button", { name: "断开 Google" }).click();
    await page
      .getByRole("alertdialog")
      .getByRole("button", { name: "确认" })
      .click();
    await expect(
      page
        .getByRole("row")
        .filter({ hasText: /Google Search Console|Google Analytics 4/ })
        .locator("[data-slot=badge]"),
    ).toHaveText(["未连接", "未连接"]);
    for (const source of ["gsc", "ga"]) {
      const connect = page.getByRole("button", {
        name: "连接 " + source.toUpperCase(),
        exact: true,
      });
      await expect(connect).toBeVisible();
      if (await connect.isEnabled()) {
        const request = page.waitForRequest(
          (req) =>
            req.url().endsWith("/api/traffic") &&
            req.postDataJSON()?.action === "connect",
        );
        await page.route(
          "**/api/traffic",
          (route) =>
            route.fulfill({ status: 400, json: { error: "测试授权请求" } }),
          { times: 1 },
        );
        await connect.click();
        expect((await request).postDataJSON().source).toBe(source);
        await expect(connect).toBeEnabled();
      }
    }
    if (process.env.SG_TMP) {
      await page.reload();
      await expect(
        page
          .getByRole("row")
          .filter({ hasText: /Google Search Console|Google Analytics 4/ })
          .locator("[data-slot=badge]"),
      ).toHaveText(["未连接", "未连接"]);
      await page.screenshot({
        path: process.env.SG_TMP + "/connections-mobile.png",
        fullPage: true,
      });
      await page.setViewportSize({ width: 1440, height: 940 });
      await page.screenshot({ path: process.env.SG_TMP + "/connections.png" });
    }
    await page.getByRole("link", { name: "返回店铺列表" }).click();
    await expect(page.locator(".connection-badges")).toContainText(
      "GSC 未连接",
    );
    await expect(page.locator(".connection-badges")).toContainText(
      "GA4 未连接",
    );
    await page.goto("/?store=" + id + "#commerce");
    await expect(commerce).toContainText("尚未绑定 GA4");
    await page.goto("/?store=" + id + "#overview");
    await expect(ov.locator(".ov-kpi strong")).toHaveText(["—", "—", "—", "—"]);
    await expect(ov).toContainText("尚未绑定");
    await expect(ov).not.toContainText("USD 42");
  } finally {
    await db.query('DELETE FROM "User" WHERE email=$1', [email]);
    await db.end();
  }
});
