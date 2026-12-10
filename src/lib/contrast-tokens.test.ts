// @vitest-environment node
// WCAG AA contrast (4.5:1 for normal text) of the colour tokens in globals.css, found by Lighthouse (docs/lighthouse.md).
import { describe, expect, it } from "vitest";
import fs from "node:fs";

const css = fs.readFileSync("src/app/globals.css", "utf8");
const light = css.slice(css.indexOf("@theme"), css.indexOf(".dark {"));
const token = (name: string) => {
  const m = new RegExp(`--color-${name}:\\s*(#[0-9a-fA-F]{6})`).exec(light);
  if (!m) throw new Error(`token ${name} not found`);
  return m[1];
};
type RGB = [number, number, number];
const rgb = (hex: string): RGB => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as RGB;
const lum = (c: RGB) => {
  const [r, g, b] = c.map((v) => {
    const x = v / 255;
    return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a: RGB, b: RGB) => {
  const [x, y] = [lum(a), lum(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
};
const over = (fg: RGB, bg: RGB, alpha: number): RGB => fg.map((v, i) => v * alpha + bg[i] * (1 - alpha)) as RGB;

const WHITE: RGB = [255, 255, 255];

describe("light theme colour tokens", () => {
  const bg = rgb(token("background"));
  const primary = rgb(token("primary"));
  const secondary = rgb(token("secondary"));
  const mint = rgb(token("mint"));

  it("secondary text is readable on white and on the page background, and white text on secondary is too", () => {
    expect(ratio(secondary, WHITE)).toBeGreaterThanOrEqual(4.5);
    expect(ratio(secondary, bg)).toBeGreaterThanOrEqual(4.5);
    expect(ratio(WHITE, secondary)).toBeGreaterThanOrEqual(4.5);
  });
  it("the light accent is readable on the dark brand sections", () => {
    expect(ratio(mint, primary)).toBeGreaterThanOrEqual(4.5);
  });
  it("muted text (primary at 70%) is readable on white and on the page background", () => {
    expect(ratio(over(primary, WHITE, 0.7), WHITE)).toBeGreaterThanOrEqual(4.5);
    expect(ratio(over(primary, bg, 0.7), bg)).toBeGreaterThanOrEqual(4.5);
  });
  it("no text uses the low opacity steps that were below 4.5:1", () => {
    const offenders: string[] = [];
    const walk = (dir: string) => {
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const p = `${dir}/${e.name}`;
        if (e.isDirectory()) walk(p);
        else if (/\.tsx$/.test(e.name) && /text-primary\/(40|45|50|55|60)\b|text-white\/(40|50|60)\b|text-slate-400\b/.test(fs.readFileSync(p, "utf8"))) offenders.push(p);
      }
    };
    walk("src");
    expect(offenders).toEqual([]);
  });
});
