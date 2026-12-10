import { describe, expect, it } from "vitest";
import { compareUsernames, normalizeUsername } from "./username";

describe("username comparison", () => {
  it("ignores case, a leading @, spaces and quotes", () => {
    expect(normalizeUsername(' @Alice_Smith ')).toBe(normalizeUsername("alice_smith"));
    expect(compareUsernames("@Alice Smith", "alicesmith")).toBe("match");
    expect(compareUsernames('"bob99"', "BOB99")).toBe("match");
  });

  it("folds look-alike characters a model confuses when reading a screenshot", () => {
    expect(compareUsernames("Iola_0", "lola_o")).toBe("match");
    expect(compareUsernames("rafi1", "rafil")).toBe("match");
  });

  it("different names are a mismatch, even when one letter differs", () => {
    expect(compareUsernames("alice_01", "alice_02")).toBe("mismatch");
    expect(compareUsernames("alice", "bob")).toBe("mismatch");
  });

  it("is unknown (never a problem) when either name is missing or blank", () => {
    expect(compareUsernames(null, "alice")).toBe("unknown");
    expect(compareUsernames("alice", undefined)).toBe("unknown");
    expect(compareUsernames("  @ ", "alice")).toBe("unknown");
    expect(compareUsernames("", "")).toBe("unknown");
  });

  it("handles Bangla names without throwing", () => {
    expect(compareUsernames("রাফি", "রাফি")).toBe("match");
    expect(compareUsernames("রাফি", "করিম")).toBe("mismatch");
  });
});
