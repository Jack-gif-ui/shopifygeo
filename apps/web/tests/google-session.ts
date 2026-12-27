import { dirname } from "node:path";
import { execFileSync } from "node:child_process";
import type { BrowserContext } from "@playwright/test";

export async function googleSession(
  context: BrowserContext,
  email: string,
  origin: string,
  scenario: "" | "unverified" | "different" | "legacy" = "",
) {
  const output = execFileSync(
    process.execPath,
    ["--import", "tsx", "tests/google-flow.ts", email, origin, scenario],
    { cwd: dirname(__dirname), encoding: "utf8" },
  );
  if (!scenario)
    await context.addCookies([JSON.parse(output.trim().split("\n").at(-1)!)]);
}
