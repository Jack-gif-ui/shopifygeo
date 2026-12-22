import {
  existsSync,
  mkdirSync,
  writeFileSync,
  readFileSync,
  appendFileSync,
  unlinkSync,
} from "node:fs";
import { parseEnv } from "node:util";
import { randomBytes } from "node:crypto";
import { execFileSync, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
process.chdir(fileURLToPath(new URL("../", import.meta.url)));
const dir = process.cwd() + "/.local",
  data = dir + "/postgres",
  envFile = "apps/web/.env.local";
const platform = "@embedded-postgres/" + process.platform + "-" + process.arch;
const bin = dir + "/node_modules/" + platform + "/native/bin/";
const secret = () => randomBytes(32).toString("hex");
const action = process.argv[2] || "start";
if (!["start", "stop", "status", "ensure"].includes(action))
  throw Error("Expected start, stop, status or ensure.");
// npm run dev can resume an existing local cluster, but never initialize one.
if (action === "ensure") {
  if (!existsSync(data + "/PG_VERSION") || !existsSync(envFile))
    process.exit(0);
  const url =
    process.env.DATABASE_URL ??
    parseEnv(readFileSync(envFile, "utf8")).DATABASE_URL;
  if (URL.parse(url)?.host !== "127.0.0.1:55432") process.exit(0);
}
mkdirSync(dir, { recursive: true, mode: 0o700 });
if (!existsSync(bin + "initdb")) {
  if (!existsSync(dir + "/package.json"))
    writeFileSync(dir + "/package.json", '{"private":true}');
  execFileSync(
    "npm",
    [
      "install",
      "--prefix",
      dir,
      "--ignore-scripts",
      "--no-fund",
      "--no-audit",
      "--save-exact",
      platform + "@17.12.0-beta.19",
    ],
    { stdio: "inherit" },
  );
}
execFileSync(process.execPath, [
  dir + "/node_modules/" + platform + "/scripts/hydrate-symlinks.js",
]);
const run = (cmd, args) => execFileSync(bin + cmd, args, { stdio: "inherit" });
const opts = ["-D", data];
const running =
  existsSync(data + "/PG_VERSION") &&
  spawnSync(bin + "pg_ctl", [...opts, "status"], { stdio: "ignore" }).status ===
    0;
if (action === "status") {
  console.log(running ? "running" : "stopped");
  process.exit(0);
}
if (action === "stop") {
  if (running) run("pg_ctl", [...opts, "stop", "-m", "fast"]);
  process.exit(0);
}
if (!existsSync(envFile)) {
  if (existsSync(data + "/PG_VERSION"))
    throw Error("Restore .env.local before restarting this database.");
  writeFileSync(
    envFile,
    "DATABASE_URL=postgresql://shopifygeo:" +
      secret() +
      "@127.0.0.1:55432/postgres\nBETTER_AUTH_URL=http://127.0.0.1:3210\nBETTER_AUTH_SECRET=" +
      secret() +
      "\nSHOPIFY_TOKEN_KEY=" +
      secret() +
      "\nSHOPIFY_CLIENT_ID=\nSHOPIFY_CLIENT_SECRET=\n",
    { mode: 0o600, flag: "wx" },
  );
}
if (!existsSync(data + "/PG_VERSION")) {
  const pwd = readFileSync(envFile, "utf8").match(
    /^DATABASE_URL=postgresql:\/\/shopifygeo:([a-f0-9]{64})@127\.0\.0\.1:55432\/postgres$/m,
  )?.[1];
  if (!pwd)
    throw Error(
      "Local init expects generated DATABASE_URL. For external PostgreSQL use npm run db:migrate directly.",
    );
  const temp = dir + "/init-" + secret();
  writeFileSync(temp, pwd + "\n", { mode: 0o600, flag: "wx" });
  try {
    run("initdb", [
      ...opts,
      "-U",
      "shopifygeo",
      "--pwfile=" + temp,
      "--auth=scram-sha-256",
      "--locale=C",
      "--encoding=UTF8",
    ]);
  } finally {
    unlinkSync(temp);
  }
  appendFileSync(
    data + "/postgresql.conf",
    "\nlisten_addresses = '127.0.0.1'\nport = 55432\nunix_socket_directories = ''\nlog_min_error_statement = panic\n",
  );
}
if (!running)
  run("pg_ctl", [...opts, "start", "-w", "-l", dir + "/postgres.log"]);
console.log("ShopifyGEO PostgreSQL ready (127.0.0.1:55432)");
