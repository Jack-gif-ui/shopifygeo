// Local-only HTTPS for Shopify's browser redirect. No public webhook endpoint.
import { createServer } from "node:https";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { X509Certificate } from "node:crypto";

process.chdir(fileURLToPath(new URL("../", import.meta.url)));
const port = 3458;
const host = "localhost:" + port;
process.env.NODE_ENV = "production";
process.env.BETTER_AUTH_URL = "https://" + host;
process.env.PORT = String(port);
process.loadEnvFile(".env.local");

if (process.argv.includes("--check")) {
  await import("../../../scripts/shopify-check.mjs");
  process.exit(process.exitCode || 0);
}

const cert = readFileSync("../../.local/tls/localhost.crt");
const key = readFileSync("../../.local/tls/localhost.key");
const leaf = new X509Certificate(cert);
if (
  leaf.ca ||
  leaf.subjectAltName !== "DNS:localhost" ||
  Date.now() >= Date.parse(leaf.validTo)
)
  throw Error("请更新仅限 localhost 的本机 HTTPS 证书。");

const { default: next } = await import("next");
const app = next({
  dev: false,
  hostname: "localhost",
  port,
  dir: process.cwd(),
});
await app.prepare();
const handle = app.getRequestHandler();
const server = createServer(
  { cert, key, minVersion: "TLSv1.2" },
  (req, res) => {
    if (
      req.headers.host !== host ||
      !req.url?.startsWith("/") ||
      req.url.startsWith("//")
    ) {
      res.writeHead(400).end();
      return;
    }
    delete req.headers.forwarded;
    for (const name of Object.keys(req.headers)) {
      if (name.startsWith("x-forwarded-")) delete req.headers[name];
    }
    req.headers["x-forwarded-proto"] = "https";
    req.headers["x-forwarded-host"] = host;
    req.headers["x-forwarded-port"] = String(port);
    res.setHeader("Referrer-Policy", "no-referrer");
    void handle(req, res).catch(() => {
      if (!res.headersSent) res.writeHead(500);
      res.end();
    });
  },
);
server.listen(port, "127.0.0.1", () => {
  console.log("ShopifyGEO", process.env.BETTER_AUTH_URL);
});
