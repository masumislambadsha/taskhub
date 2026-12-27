import { globSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = join(__dirname, "../../..");
const files = globSync("src/**/*.tsx", { cwd: root }).map((file) => ({ file, code: readFileSync(join(root, file), "utf8") }));

/**
 * What stands in for a part that is still loading must be ready at once. One that waits for something itself (even for
 * its translation) can arrive after the part it stands in for, and the browser then fails to put it in the page.
 */
describe("loading placeholders wait for nothing", () => {
  it("no loading page is async", () => {
    const loading = files.filter((f) => f.file.endsWith("loading.tsx"));
    expect(loading.length).toBeGreaterThan(10);
    expect(loading.filter((f) => /export default async\b/.test(f.code)).map((f) => f.file)).toEqual([]);
  });

  it("no Suspense fallback is an async component", () => {
    const names = new Set(files.flatMap((f) => [...f.code.matchAll(/fallback=\{\s*<(\w+)/g)].map((m) => m[1])));
    expect(names.size).toBeGreaterThan(3);
    const slow = [...names].filter((name) => files.some((f) => new RegExp(`async function ${name}\\b|const ${name} = async\\b`).test(f.code)));
    expect(slow).toEqual([]);
  });
});
