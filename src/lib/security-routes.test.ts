import { readFileSync } from "node:fs";
import { globSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * The route checklist (docs/security-routes.md) must list every API route, and only routes that
 * exist. Adding a route without deciding and writing down how it is protected fails this test.
 */
describe("security route checklist", () => {
  const root = path.join(process.cwd(), "src/app/api");
  const routes = globSync("**/route.ts", { cwd: root })
    .map((f) => `/api/${f.replace(/\\/g, "/").replace(/\/route\.ts$/, "")}`)
    .sort();
  const doc = readFileSync(path.join(process.cwd(), "docs/security-routes.md"), "utf8");
  const listed = [...doc.matchAll(/^\| `(\/api\/[^`]+)` \|/gm)].map((m) => m[1]).sort();

  it("lists every route", () => {
    expect(routes.filter((r) => !listed.includes(r)), "add these to docs/security-routes.md").toEqual([]);
  });

  it("lists nothing that no longer exists", () => {
    expect(listed.filter((r) => !routes.includes(r))).toEqual([]);
  });

  it("every public route has a note saying why that is safe", () => {
    const rows = doc.split("\n").filter((l) => /^\| `\/api\//.test(l));
    for (const row of rows) {
      const cells = row.split("|").map((c) => c.trim());
      if (/public by design/.test(cells[3])) expect(cells[4].length, row).toBeGreaterThan(20);
    }
  });
});
