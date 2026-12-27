import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";

// A hidden link or a disabled feature flag can pass the HTTP checks while
// still putting sample data back into the production source tree.
test("production contains no demo routes, switches or fixture imports", () => {
  for (const root of ["app", "components", "lib"]) {
    for (const file of readdirSync(root, {
      recursive: true,
      encoding: "utf8",
    })) {
      if (!/\.tsx?$/.test(file)) continue;
      const path = join(root, file);
      assert.doesNotMatch(path, /(?:^|[\\/])(?:demo|heyice)[\\/]|-demo\.ts$/);
      assert.doesNotMatch(
        readFileSync(path, "utf8"),
        /NEXT_PUBLIC_SG_DISABLE_DEMO|演示工作台|\/heyice\b|\/demo\b|tests\/fixtures\//,
        path,
      );
    }
  }
});
