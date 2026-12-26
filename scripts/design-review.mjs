// Only use the local cluster created by npm run setup. Never migrate a store DB.
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { Client } from "pg";

const local = parseEnv(
  readFileSync("apps/web/.env.local", "utf8"),
).DATABASE_URL;
if (
  !/^postgresql:\/\/shopifygeo:[a-f0-9]{64}@127\.0\.0\.1:55432\/postgres$/.test(
    local,
  )
)
  throw new Error(
    "完整验收需要 npm run setup 创建的本机测试环境。仅检查公开页面可运行 npm run design:public。",
  );

execFileSync(process.execPath, ["scripts/local-db.mjs", "ensure"], {
  env: { ...process.env, DATABASE_URL: local },
  stdio: "inherit",
});
const admin = new Client({ connectionString: local });
const name = "shopifygeo_visual_" + randomBytes(8).toString("hex");
const database = new URL(local);
database.pathname = "/" + name;
const env = {
  ...process.env,
  DATABASE_URL: database.href,
  SG_VISUAL_DATABASE_URL: database.href,
};
await admin.connect();
try {
  await admin.query("CREATE DATABASE " + name);
  try {
    execFileSync("npm", ["run", "db:migrate"], { env, stdio: "inherit" });
    execFileSync("npm", ["run", "design:public"], { env, stdio: "inherit" });
  } finally {
    // Only reached after our own CREATE succeeded. The name is generated above.
    await admin.query("DROP DATABASE " + name + " WITH (FORCE)");
  }
} finally {
  await admin.end();
}
