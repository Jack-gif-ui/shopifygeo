import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

const file = fileURLToPath(new URL("../apps/web/.env.local", import.meta.url));
if (existsSync(file)) process.loadEnvFile(file);
const env = process.env;
function check(label, valid) {
  console.log(label, valid ? "已设置" : "缺失或格式错误");
  if (!valid) process.exitCode = 1;
}
check("SHOPIFY_CLIENT_ID", !!env.SHOPIFY_CLIENT_ID?.trim());
check(
  "SHOPIFY_CLIENT_SECRET",
  !!env.SHOPIFY_CLIENT_SECRET?.trim() &&
    env.SHOPIFY_CLIENT_SECRET?.trim() !== env.SHOPIFY_CLIENT_ID?.trim(),
);
check("SHOPIFY_TOKEN_KEY", /^[0-9a-f]{64}$/i.test(env.SHOPIFY_TOKEN_KEY || ""));
check("BETTER_AUTH_SECRET", (env.BETTER_AUTH_SECRET?.length ?? 0) >= 32);
check("DATABASE_URL", !!env.DATABASE_URL?.trim());
const url = URL.parse(env.BETTER_AUTH_URL || "");
const valid =
  url &&
  (url.protocol === "https:" ||
    (url.protocol === "http:" &&
      ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname))) &&
  url.href === url.origin + "/";
check("BETTER_AUTH_URL", valid);
if (valid) {
  console.log("应用地址", url.origin);
  console.log("授权回调", url.origin + "/api/shopify/callback");
  console.log("卸载通知", url.origin + "/api/shopify/uninstalled");
  if (
    url.protocol !== "https:" ||
    ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname)
  )
    console.log(
      "当前为本机地址。接收 Shopify 卸载通知需要外部可访问的 HTTPS 地址。",
    );
}
console.log("仅检查本地配置。应用凭证和授权范围需在商家授权时验证。");
