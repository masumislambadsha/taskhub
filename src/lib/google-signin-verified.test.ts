// @vitest-environment node
import { describe, expect, it } from "vitest";
import { googleEmailVerified } from "@/lib/google-signin";

describe("Google sign-in requires a verified address", () => {
  it("accepts only email_verified === true", () => {
    expect(googleEmailVerified({ email_verified: true })).toBe(true);
  });
  it("refuses false, missing, string or absent profiles", () => {
    expect(googleEmailVerified({ email_verified: false })).toBe(false);
    expect(googleEmailVerified({})).toBe(false);
    expect(googleEmailVerified({ email_verified: "true" })).toBe(false);
    expect(googleEmailVerified(undefined)).toBe(false);
    expect(googleEmailVerified(null)).toBe(false);
  });
});

describe("auth.ts wiring", () => {
  it("the sign-in callback refuses before creating or linking an account", async () => {
    const { readFileSync } = await import("node:fs");
    const src = readFileSync("src/lib/auth.ts", "utf8");
    const guard = src.indexOf("googleEmailVerified(profile)");
    const create = src.indexOf("ensureGoogleUser(user)");
    expect(guard).toBeGreaterThan(-1);
    expect(guard).toBeLessThan(create);
  });
});
