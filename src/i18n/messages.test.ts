// @vitest-environment node
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import en from "../../messages/en.json";
import bn from "../../messages/bn.json";
import { chooseLocale, fromAcceptLanguage } from "./config";
import { ERROR_CODES, describeApiError } from "@/lib/error-codes";
import { formatCoins, formatDateTime } from "@/lib/format";

function flatten(o: Record<string, unknown>, prefix = ""): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(o)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === "object") Object.assign(out, flatten(v as Record<string, unknown>, key));
    else out[key] = String(v);
  }
  return out;
}
const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\s*[,}]/g)].map((m) => m[1]).sort().join(",");

describe("message files", () => {
  const e = flatten(en);
  const b = flatten(bn);
  it("have the same keys in English and Bangla", () => {
    expect(Object.keys(b).sort()).toEqual(Object.keys(e).sort());
  });
  it("have no empty text, and Bangla is not a copy of English", () => {
    for (const [k, v] of Object.entries(b)) {
      expect(v.trim(), k).not.toBe("");
      if (/[A-Za-z]{4,}/.test(e[k].replace(/\{\w+\}/g, "")) && !/^(you@example\.com)$/.test(e[k]) && !/TaskHub/.test(e[k])) expect(v, `${k} is not translated`).not.toBe(e[k]);
    }
  });
  it("use the same placeholders in both languages", () => {
    for (const k of Object.keys(e)) expect(placeholders(b[k]), k).toBe(placeholders(e[k]));
  });
  it("write a counted number in the digits of the language", () => {
    // `{count}` alone is written as "3" in Bangla too; `{count, number}` and `{count, plural, …}` give "৩".
    const counted = Object.entries(e).flatMap(([k, v]) => [...v.matchAll(/\{(\w+), (?:plural|number)/g)].map((m) => [k, m[1]]));
    expect(counted.filter(([k, name]) => b[k].includes(`{${name}}`))).toEqual([]);
  });
  it("have a message for every API error code", () => {
    for (const code of ERROR_CODES) {
      expect(e[`errors.${code}`], code).toBeTruthy();
      expect(b[`errors.${code}`], code).toBeTruthy();
    }
  });
  it("have a sidebar message for every sidebar item", () => {
    const src = fs.readFileSync(path.join(process.cwd(), "src/components/layout/Sidebar.tsx"), "utf8");
    const keys = [...src.matchAll(/label: "(\w+)"/g)].map((m) => m[1]);
    expect(keys.length).toBeGreaterThan(20);
    for (const k of keys) {
      expect(e[`sidebar.${k}`], k).toBeTruthy();
      expect(b[`sidebar.${k}`], k).toBeTruthy();
    }
  });
});

describe("choosing the language", () => {
  it("prefers the user's setting, then the cookie, then the browser, then English", () => {
    expect(chooseLocale({ user: "bn", cookie: "en", acceptLanguage: "en" })).toBe("bn");
    expect(chooseLocale({ cookie: "bn", acceptLanguage: "en" })).toBe("bn");
    expect(chooseLocale({ acceptLanguage: "fr;q=0.9, bn-BD;q=0.8, en;q=0.5" })).toBe("bn");
    expect(chooseLocale({ acceptLanguage: "fr" })).toBe("en");
    expect(chooseLocale({ cookie: "xx" })).toBe("en");
    expect(fromAcceptLanguage(null)).toBeNull();
  });
});

describe("error codes and formatting", () => {
  it("translates a known code, shows other text as it is, and falls back to the generic message", () => {
    const t = (k: string) => `T(${k})`;
    expect(describeApiError(t, "INSUFFICIENT_COINS")).toBe("T(INSUFFICIENT_COINS)");
    expect(describeApiError(t, "Some sentence")).toBe("Some sentence");
    expect(describeApiError(t, { fieldErrors: {} })).toBe("T(UNKNOWN)");
  });
  it("writes Bangla digits for bn and shows Dhaka time", () => {
    expect(formatCoins(1250, "bn")).toBe("১,২৫০");
    expect(formatCoins(1250, "en")).toBe("1,250");
    // 18:30 UTC is 00:30 the next day in Dhaka.
    expect(formatDateTime("2026-01-01T18:30:00Z", "en")).toContain("Jan 2, 2026");
  });
});
