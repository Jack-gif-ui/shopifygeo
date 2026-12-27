import { defineConfig } from "@playwright/test";
import { randomBytes } from "node:crypto";

const baseURL = "http://127.0.0.1:3241";
const database = process.env.SG_VISUAL_DATABASE_URL;
if (database) {
  const target = new URL(database);
  if (
    !["postgresql:", "postgres:"].includes(target.protocol) ||
    target.host !== "127.0.0.1:55432" ||
    target.search ||
    target.hash ||
    !/^\/shopifygeo_visual_[0-9a-f]{16}$/.test(target.pathname)
  ) {
    throw new Error("仅允许本机临时视觉测试库");
  }
  process.env.DATABASE_URL = database;
}
process.env.BETTER_AUTH_SECRET ||= randomBytes(32).toString("hex");

export default defineConfig({
  testDir: "./visual",
  outputDir: "../../design-artifacts/results",
  reporter: [
    ["list"],
    ["html", { outputFolder: "../../design-artifacts/report", open: "never" }],
  ],
  workers: 2,
  use: { baseURL, channel: "chrome", reducedMotion: "reduce", locale: "zh-CN" },
  projects: [
    { name: "desktop", use: { viewport: { width: 1440, height: 960 } } },
  ],
  webServer: {
    command: "npm exec -- next start -H 127.0.0.1 -p 3241",
    url: baseURL,
    reuseExistingServer: false,
    env: {
      BETTER_AUTH_URL: baseURL,
      BETTER_AUTH_SECRET: process.env.BETTER_AUTH_SECRET,
      DATABASE_URL: database || "postgresql://127.0.0.1:1/unavailable",
      GOOGLE_LOGIN_CLIENT_ID: "qa.apps.googleusercontent.com",
      GOOGLE_LOGIN_CLIENT_SECRET: "local-fake-google",
      GOOGLE_CLIENT_ID: "",
      GOOGLE_CLIENT_SECRET: "",
      AI_MONITOR_SHOPS: "",
      SHOPIFY_CLIENT_ID: "",
      SHOPIFY_CLIENT_SECRET: "",
    },
  },
});
