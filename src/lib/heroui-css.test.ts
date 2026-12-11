// @vitest-environment node
// HeroUI's component styles are not in globals.css (docs/lighthouse.md): every file that renders a HeroUI component has
// to import src/app/heroui-components.css itself, or its components would be unstyled.
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

function sourceFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? sourceFiles(p) : /\.(ts|tsx)$/.test(e.name) ? [p] : [];
  });
}

const src = path.join(__dirname, "..");

describe("HeroUI component styles", () => {
  it("stay out of the global stylesheet", () => {
    const css = fs.readFileSync(path.join(src, "app", "globals.css"), "utf8");
    expect(css).not.toMatch(/@import\s+["']@heroui\/styles["']/);
    expect(css).not.toMatch(/@heroui\/styles\/components/);
    expect(css).not.toMatch(/@plugin\s+["']daisyui["']/);
  });

  it("are imported by every file that imports @heroui/react", () => {
    const missing = sourceFiles(src)
      .filter((f) => /from\s+["']@heroui\/react["']/.test(fs.readFileSync(f, "utf8")))
      .filter((f) => !/import\s+["']@\/app\/heroui-components\.css["']/.test(fs.readFileSync(f, "utf8")))
      .map((f) => path.relative(src, f));
    expect(missing).toEqual([]);
  });
});
