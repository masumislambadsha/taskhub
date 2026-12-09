// @vitest-environment node
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import en from "../../messages/en.json";
import bn from "../../messages/bn.json";
import { apiError } from "./api-errors";
import { ERROR_CODES, ERROR_SENTENCES, describeApiError } from "./error-codes";

function files(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return files(p);
    return /\.(ts|tsx)$/.test(e.name) && !/\.test\./.test(e.name) ? [p] : [];
  });
}

describe("the error codes the API sends", () => {
  const root = path.join(__dirname, "..");
  const source = [...files(path.join(root, "app", "api")), ...files(__dirname)].filter((f) => !f.endsWith("error-codes.ts"));
  const text = source.map((f) => fs.readFileSync(f, "utf8")).join("\n");
  // apiError("X", ...), `code: "X"` and ["X", 409] tables.
  const used = new Set(
    [...text.matchAll(/apiError\(\s*"([A-Z][A-Z_]+)"|\bcode:\s*"([A-Z][A-Z_]+)"|\["([A-Z][A-Z_]+)",\s*\d{3}\]/g)].map((m) => m[1] ?? m[2] ?? m[3]),
  );

  it("uses only codes from the central list", () => {
    const unknown = [...used].filter((c) => !(ERROR_CODES as readonly string[]).includes(c));
    // The admin two-factor codes drive the admin step-up prompt (src/components/admin/StepUpPrompt.tsx), not a message.
    const adminFlow = ["MFA_SETUP_REQUIRED", "MFA_REQUIRED", "STEP_UP_REQUIRED", "MFA_NOT_CONFIGURED"];
    expect(unknown.filter((c) => !adminFlow.includes(c))).toEqual([]);
  });

  it("has an English sentence for every code, and a message in both languages", () => {
    for (const code of ERROR_CODES) {
      expect(ERROR_SENTENCES[code], code).toBeTruthy();
      expect((en.errors as Record<string, string>)[code], `en ${code}`).toBeTruthy();
      expect((bn.errors as Record<string, string>)[code], `bn ${code}`).toBeTruthy();
    }
    expect(Object.keys(en.errors).sort()).toEqual([...ERROR_CODES].sort());
    expect(Object.keys(bn.errors).sort()).toEqual([...ERROR_CODES].sort());
  });

  it("lists no code that nothing sends", () => {
    const unused = ERROR_CODES.filter((c) => !used.has(c) && !text.includes(`"${c}"`));
    expect(unused).toEqual([]);
  });

  it("sends the English sentence next to the code", async () => {
    const res = apiError("CURRENT_PASSWORD_INCORRECT", 400);
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "Current password is incorrect", code: "CURRENT_PASSWORD_INCORRECT" });
    const custom = await apiError("TOO_FAST", 400, { error: "Spend more time. You can submit in 4 seconds.", params: { seconds: 4 } }).json();
    expect(custom).toMatchObject({ code: "TOO_FAST", error: "Spend more time. You can submit in 4 seconds.", params: { seconds: 4 } });
  });

  it("translates by code first, with placeholders", () => {
    const t = (k: string, v?: Record<string, string | number>) => `T(${k}${v ? JSON.stringify(v) : ""})`;
    expect(describeApiError(t, "Some sentence", 400, "TOO_FAST", { seconds: 4 })).toBe('T(TOO_FAST{"seconds":4})');
    expect(describeApiError(t, "Some sentence", 400, "NOT_A_CODE")).toBe("Some sentence");
  });
});
