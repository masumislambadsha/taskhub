import { describe, expect, it } from "vitest";
import { SCENES, captionText, concatList, sceneFileName } from "./video";

describe("demo video scenes", () => {
  it("has the six scenes in order, with unique file-safe ids and at least one caption each", () => {
    expect(SCENES.map((s) => s.id)).toEqual(["landing", "buyer-post", "worker-submit", "buyer-approve", "admin", "chat"]);
    expect(new Set(SCENES.map((s) => s.id)).size).toBe(SCENES.length);
    for (const s of SCENES) {
      expect(s.id).toMatch(/^[a-z0-9-]+$/);
      expect(s.captions.length).toBeGreaterThan(0);
      for (const c of s.captions) expect(c.length).toBeLessThanOrEqual(90);
    }
  });

  it("builds a caption with the scene position", () => {
    expect(captionText(SCENES[0], 0)).toBe("1/6  Landing page and Bangla: TaskHub: buyers post small tasks, workers do them for coins");
    expect(captionText(SCENES[5], 3)).toContain("6/6");
  });

  it("appends a fact read from the running app", () => {
    expect(captionText(SCENES[1], 5, "balance 167 to 147 coins")).toContain("(balance 167 to 147 coins)");
  });

  it("refuses a step that has no caption", () => {
    expect(() => captionText(SCENES[0], 99)).toThrow(/no caption/);
  });

  it("names scene files so that sorting gives the playing order", () => {
    const names = SCENES.map((s, i) => sceneFileName(i, s));
    expect(names[0]).toBe("01-landing.webm");
    expect([...names].sort()).toEqual(names);
  });

  it("writes an ffmpeg concat list and escapes quotes", () => {
    expect(concatList(["/a/1.webm", "/a/2.webm"])).toBe("file '/a/1.webm'\nfile '/a/2.webm'\n");
    expect(concatList(["/a/it's.webm"])).toBe("file '/a/it'\\''s.webm'\n");
    expect(() => concatList([])).toThrow();
  });
});
