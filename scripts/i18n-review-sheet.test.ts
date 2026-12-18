// @vitest-environment node
import { describe, expect, it } from "vitest";
import { buildGroups, toCsv } from "./i18n-review-sheet";

describe("i18n review sheet", () => {
  const en = { "a.x": "Hello", "a.y": "Bye", "b.z": "A much longer English sentence here", "adminQ.k": "Admin only text that is long enough", "a.n": "42" };
  const bn = { "a.x": "হ্যালো", "a.y": "Bye", "b.z": "অনেক লম্বা একটি বাক্য", "adminQ.k": "অ্যাডমিন", "a.n": "42" };

  it("puts user-visible groups by size first and admin last, and flags untranslated text", () => {
    const g = buildGroups(en, bn, () => true);
    expect(g.map((x) => x.ns)).toEqual(["b", "a", "adminQ"]);
    const a = g.find((x) => x.ns === "a")!;
    expect(a.rows.find((r) => r.key === "a.y")!.untranslated).toBe(true);
    expect(a.rows.find((r) => r.key === "a.x")!.untranslated).toBe(false);
    expect(a.rows.find((r) => r.key === "a.n")!.untranslated).toBe(false); // no letters: nothing to translate
  });

  it("writes a CSV with key, English, Bangla, notes and quotes safely", () => {
    const csv = toCsv(buildGroups({ "a.q": 'Say "hi", ok' }, { "a.q": "বলুন" }, () => true));
    expect(csv.startsWith("\uFEFFkey,English,Bangla,notes\r\n")).toBe(true);
    expect(csv).toContain('"a.q","Say ""hi"", ok","বলুন",""');
  });
});
