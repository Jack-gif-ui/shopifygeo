import { defineConfig } from "@playwright/test";
const localHttps = process.env.SG_LOCAL_HTTPS === "1";
const baseURL = localHttps ? "https://localhost:3458" : "http://127.0.0.1:3210";
export default defineConfig({
  testDir: "./tests",
  testMatch: "**/*.spec.ts",
  workers: 1,
  timeout: 18000,
  use: {
    baseURL,
    channel: "chrome",
    viewport: { width: 1440, height: 940 },
  },
  webServer: localHttps
    ? undefined
    : {
        command: "npm start",
        url: "http://127.0.0.1:3210",
        reuseExistingServer: true,
        env: {
          GOOGLE_LOGIN_CLIENT_ID: "qa.apps.googleusercontent.com",
          GOOGLE_LOGIN_CLIENT_SECRET: "local-fake-google",
        },
      },
});
