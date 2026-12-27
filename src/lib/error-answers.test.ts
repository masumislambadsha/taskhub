// @vitest-environment node
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { ERROR_CODES } from "@/lib/error-codes";

/** These answer programs, not people: API keys, webhooks, the MCP tools. Their errors are documented in English. */
const FOR_PROGRAMS = ["src/app/api/v1/api-keys/", "src/app/api/v1/webhooks/", "src/app/api/v1/external/", "src/app/api/mcp/"];
/** The sign-in of the mobile app reads the field errors of its own form. */
const FIELD_ERRORS = ["src/app/api/v1/auth/login/route.ts"];
/** Asked only by our own code, which shows its own message when they fail. */
const NEVER_SHOWN = ["INVALID_LOCALE", "INVALID_SUBSCRIPTION", "TOO_MANY_DEVICES", "INVALID_SETTINGS"];

function routes(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? routes(p) : e.name === "route.ts" ? [p] : [];
  });
}

describe("API errors", () => {
  it("carry a code, so a person reads them in their own language", () => {
    const plain: string[] = [];
    for (const file of routes("src/app/api")) {
      if (FOR_PROGRAMS.some((p) => file.startsWith(p)) || FIELD_ERRORS.includes(file)) continue;
      const source = fs.readFileSync(file, "utf8");
      // `NextResponse.json({ error: ... })` without a code. `apiError(code, status)` always has one.
      for (const [answer, value] of source.matchAll(/\bjson\(\s*\{\s*error(?::\s*([^,}]+))?[^}]*\}/g)) {
        const code = /^"([A-Z_]+)"$/.exec(value?.trim() ?? "")?.[1];
        if (/\bcode\b/.test(answer) || (code && ((ERROR_CODES as readonly string[]).includes(code) || NEVER_SHOWN.includes(code)))) continue;
        plain.push(`${file}: ${answer.replace(/\s+/g, " ")}`);
      }
    }
    expect(plain, "use apiError() with a code from src/lib/error-codes.ts and a text in errors.*").toEqual([]);
  });
});
