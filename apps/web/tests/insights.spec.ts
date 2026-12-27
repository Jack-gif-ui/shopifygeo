import { test, expect } from "@playwright/test";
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
