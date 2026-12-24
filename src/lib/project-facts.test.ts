// @vitest-environment node
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { STACK } from "@/components/ui/MarqueeStack";
import { PAYMENT_GATEWAYS } from "@/lib/constants";
import { PROJECT_FACTS } from "./project-facts";

const ROOT = path.resolve(__dirname, "../..");

function files(dir: string, wanted: RegExp): string[] {
  return readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap((e) => {
    if (e.name === "node_modules" || e.name === "dist" || e.name.startsWith(".")) return [];
    const p = path.join(dir, e.name);
    return e.isDirectory() ? files(p, wanted) : wanted.test(e.name) ? [p] : [];
  });
}

describe("the numbers on the home page", () => {
  it("counts the automated tests", () => {
    const tests = ["src", "server", "scripts", "e2e"].flatMap((d) => files(d, /\.(test|spec)\.tsx?$/));
    const count = tests.reduce((sum, f) => sum + (readFileSync(path.join(ROOT, f), "utf8").match(/^[ \t]*(?:it|test)(?:\.(?:each|skipIf|runIf)\b[^\n]*)?\(/gm)?.length ?? 0), 0);
    expect(count).toBeGreaterThanOrEqual(PROJECT_FACTS.tests);
    // When this fails, there is something to be proud of: write the new number.
    expect(count).toBeLessThan(PROJECT_FACTS.tests + 500);
  });

  it("counts the API routes", () => {
    const count = files("src/app/api", /^route\.ts$/).length;
    expect(count).toBeGreaterThanOrEqual(PROJECT_FACTS.apiRoutes);
    expect(count).toBeLessThan(PROJECT_FACTS.apiRoutes + 30);
  });

  it("only names tools that the project really uses", () => {
    const used = new Set<string>(PAYMENT_GATEWAYS);
    for (const f of ["package.json", "server/package.json"]) {
      const p = JSON.parse(readFileSync(path.join(ROOT, f), "utf8"));
      for (const name of Object.keys({ ...p.dependencies, ...p.devDependencies })) used.add(name);
    }
    for (const { name, uses } of STACK) expect(used.has(uses), `${name} (${uses})`).toBe(true);
  });
});
