import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

test("predev leaves fresh checkouts and external databases alone", (t) => {
  const root = mkdtempSync(join(tmpdir(), "shopifygeo-predev-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, "scripts"));
  const script = join(root, "scripts/local-db.mjs");
  copyFileSync(new URL("./local-db.mjs", import.meta.url), script);
  const ensure = (env = {}) =>
    execFileSync(process.execPath, [script, "ensure"], {
      cwd: root,
      env: { PATH: "", ...env },
    });

  ensure();
  assert.equal(existsSync(join(root, ".local")), false);

  mkdirSync(join(root, ".local/postgres"), { recursive: true });
  writeFileSync(join(root, ".local/postgres/PG_VERSION"), "17");
  mkdirSync(join(root, "apps/web"), { recursive: true });
  const envFile = join(root, "apps/web/.env.local");
  writeFileSync(envFile, "DATABASE_URL=postgresql://localhost:5432/external");
  ensure();
  writeFileSync(envFile, "DATABASE_URL=postgresql://127.0.0.1:55432/postgres");
  ensure({ DATABASE_URL: "postgresql://localhost:5432/external" });
  assert.equal(existsSync(join(root, ".local/package.json")), false);
});
