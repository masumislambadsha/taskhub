// @vitest-environment node
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import en from "../../messages/en.json";
import bn from "../../messages/bn.json";
import { loginSchema, registerSchema } from "./validators/auth";
import { withdrawalSchema } from "./validators/withdrawal";
import { VALIDATION_KEYS, validationText } from "./validation-text";

describe("form validation sentences", () => {
  const issues = (r: { success: boolean; error?: { issues: { message: string }[] } }) => (r.success ? [] : r.error!.issues.map((i) => i.message));
  const produced = new Set([
    ...issues(loginSchema.safeParse({ email: "x", password: "1" })),
    ...issues(registerSchema.safeParse({ name: "a", email: "x", password: "1", confirmPassword: "2", role: "worker" })),
    ...issues(registerSchema.safeParse({ name: "Rina", email: "r@e.test", password: "123456", confirmPassword: "654321", role: "worker" })),
    ...issues(withdrawalSchema.safeParse({ coinRequested: 5, paymentSystem: "", accountNumber: "" })),
  ]);

  it("every sentence the auth and withdrawal schemas can produce has a message key", () => {
    expect(produced.size).toBeGreaterThanOrEqual(7);
    for (const m of produced) expect(VALIDATION_KEYS[m], `no key for "${m}"`).toBeTruthy();
  });

  it("every literal message in the validators is in the table", () => {
    for (const file of ["auth.ts", "withdrawal.ts"]) {
      const src = fs.readFileSync(path.join(__dirname, "validators", file), "utf8");
      for (const m of src.matchAll(/(?:\(\s*|message:\s*)"([^"]+)"/g)) {
        if (/^(worker|buyer|)$/.test(m[1])) continue; // enum values, not messages
        expect(VALIDATION_KEYS[m[1]], `no key for "${m[1]}"`).toBeTruthy();
      }
    }
  });

  it("has both languages for every key, and falls back to the sentence it does not know", () => {
    for (const key of new Set(Object.values(VALIDATION_KEYS))) {
      expect((en.validation as Record<string, string>)[key], `en ${key}`).toBeTruthy();
      expect((bn.validation as Record<string, string>)[key], `bn ${key}`).toBeTruthy();
    }
    expect(validationText((k) => `T(${k})`, "Invalid email")).toBe("T(invalidEmail)");
    expect(validationText((k) => `T(${k})`, "Some default zod text")).toBe("Some default zod text");
    expect(validationText((k) => `T(${k})`, undefined)).toBeUndefined();
  });
});
