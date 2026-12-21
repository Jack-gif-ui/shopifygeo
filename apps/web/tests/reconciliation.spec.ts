import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { config } from "dotenv";
import { Client } from "pg";
import { recent, period } from "../lib/traffic";

config({ path: ".env.local", quiet: true });
test("Google daily coverage, scoped URL comparison, keyboard, CSV and mobile", async ({
  page,
  baseURL,
}) => {
  const email = randomUUID() + "@example.test",
    db = new Client({ connectionString: process.env.DATABASE_URL });
  await db.connect();
  const post = (path: string, data: object) =>
    page.request.post(path, { headers: { Origin: baseURL! }, data });
  try {
    expect(
      (
        await post("/api/auth/sign-up/email", {
          email,
          password: randomUUID(),
          name: "QA Google",
        })
      ).ok(),
    ).toBeTruthy();
    const domain = randomUUID() + ".myshopify.com",
      origin = "https://" + domain,
      site = origin + "/",
      url = origin + "/products/ice";
    const {
      shop: { id },
    } = await (
      await post("/api/shops", { action: "add", domain, name: "核对测试" })
    ).json();
    await db.query(
      'UPDATE "Shop" SET "connectedAt"=NOW(),"storefront"=$2,"googleSite"=$3,"analyticsProperty"=$4,"googleBox"=$5 WHERE id=$1',
      [id, origin, site, "properties/123", "mock"],
    );
    const { start, end } = recent(new Date(), 7);
    for (const day of period(start, end))
      await db.query(
        'INSERT INTO "TrafficDay" ("shopId",kind,property,day,payload,"updatedAt") VALUES($1,$2,$3,$4,$5,NOW())',
        [
          id,
          "overall",
          origin + "|" + site,
          day,
          JSON.stringify({
            pages: [
              { url, clicks: 3, impressions: 40 },
              { url: origin + "/", clicks: 1, impressions: 10 },
            ],
          }),
        ],
      );
    const repair = {
      action: "fillGap",
      id,
      kind: "overall",
      property: site,
      origin,
      start,
      end,
      from: start,
      to: end,
      confirm: true,
    };
    for (const extra of [
      { confirm: false },
      { property: "other" },
      { kind: "invalid" },
      { from: "2020-01-01" },
    ]) {
      expect(
        (await post("/api/traffic", { ...repair, ...extra })).status(),
      ).toBe(400);
    }
    const writes: string[] = [];
    page.on("request", (req) => {
      if (
        req.url().endsWith("/api/traffic") &&
        req.postDataJSON()?.action !== "read"
      )
        writes.push(req.url());
    });
    await page.goto("/?store=" + id + "#sources");
    const panel = page.locator(".recon");
    await page.getByRole("link", { name: "数据核对", exact: true }).focus();
    await page.keyboard.press("Enter");
    await expect(panel).toContainText("缺少 21 天日报");
    await expect(
      panel
        .locator(".coverage-strip")
        .first()
        .locator('[data-state="missing"]'),
    ).toHaveCount(21);
    await panel.getByRole("button", { name: "近 7 天" }).click();
    await expect(panel).toContainText("日报齐全");
    const check = panel.getByRole("button", { name: "核对差异" });
    await panel.getByLabel("点击次数").fill("28");
    await check.click();
    await expect(panel.getByRole("status")).toContainText("一致");
    const address = panel.getByLabel(/页面网址/);
    await address.fill("https://other.example/");
    await check.click();
    await expect(address).toBeFocused();
    await expect(panel.getByRole("alert")).toContainText("当前店铺");
    await address.fill(url + "?utm_source=qa");
    await check.click();
    await expect(panel.getByRole("status")).toContainText("差值 -7（-25%）");
    const downloaded = page.waitForEvent("download");
    await panel.getByRole("button", { name: "导出核对 CSV" }).click();
    const csv = await readFile(await (await downloaded).path(), "utf8");
    expect(csv).toContain(url + ",点击次数,21,28,-7,-25,有差异");
    expect(csv).not.toContain("utm_source");
    if (process.env.SG_TMP)
      await panel.screenshot({ path: process.env.SG_TMP + "/check.png" });
    await page.setViewportSize({ width: 390, height: 844 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(390);
    await panel.getByRole("button", { name: /GA4/ }).click();
    await expect(panel.getByLabel("会话数")).toHaveValue("");
    await expect(panel.getByRole("status")).toBeEmpty();
    await panel.getByLabel("会话数").fill("0");
    await check.click();
    await expect(panel.getByRole("status")).toContainText("缺少 7 天日报");
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(390);
    const fill = panel.getByRole("button", { name: "补齐此段" });
    if (await fill.count()) {
      await fill.click();
      await page
        .getByRole("alertdialog")
        .getByRole("button", { name: "取消" })
        .click();
    }
    expect(writes).toEqual([]);
  } finally {
    await db.query('DELETE FROM "User" WHERE email=$1', [email]);
    await db.end();
  }
});
