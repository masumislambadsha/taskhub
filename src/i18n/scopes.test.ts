// @vitest-environment node
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import en from "../../messages/en.json";
import bn from "../../messages/bn.json";
import { MESSAGE_SCOPES, rootMessages, scopeMessages, type MessageScope } from "./scopes";

function sources(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return sources(p);
    return /\.tsx?$/.test(e.name) && !/\.test\.tsx?$/.test(e.name) ? [p] : [];
  });
}

const USE = /(useTranslations|getTranslations)\(\s*(?:\{[^)]*?namespace:\s*)?["'`](\w+)["'`]/g;
const files = sources("src").map((f) => f.split(path.sep).join("/"));

describe("message scopes", () => {
  it("every scoped namespace exists in both languages, and in one scope only", () => {
    const seen = new Set<string>();
    for (const s of Object.values(MESSAGE_SCOPES)) {
      for (const ns of s.namespaces) {
        expect(ns in en && ns in bn, ns).toBe(true);
        expect(seen.has(ns), `${ns} in two scopes`).toBe(false);
        seen.add(ns);
      }
    }
  });

  it("root and scope messages together are every namespace, nothing twice", () => {
    for (const all of [en, bn] as Record<string, unknown>[]) {
      const parts = [rootMessages(all), ...(Object.keys(MESSAGE_SCOPES) as MessageScope[]).map((k) => scopeMessages(all, k))];
      const keys = parts.flatMap((p) => Object.keys(p));
      expect(new Set(keys).size).toBe(keys.length);
      expect([...keys].sort()).toEqual(Object.keys(all).sort());
    }
  });

  it("no client code outside a scope's folders reads that scope's namespaces", () => {
    const owner = new Map<string, MessageScope>();
    for (const [scope, s] of Object.entries(MESSAGE_SCOPES)) for (const ns of s.namespaces) owner.set(ns, scope as MessageScope);
    const bad: string[] = [];
    for (const f of files) {
      const src = fs.readFileSync(f, "utf8");
      const isClient = /^\s*["']use client["']/m.test(src.slice(0, 200));
      for (const m of src.matchAll(USE)) {
        const scope = owner.get(m[2]);
        if (!scope) continue;
        // The server-side getTranslations of a server component needs no provider.
        if (m[1] === "getTranslations" && !isClient) continue;
        if (!(MESSAGE_SCOPES[scope].folders as readonly string[]).some((d) => f.startsWith(d))) bad.push(`${f}: ${m[2]} (${scope})`);
      }
    }
    expect(bad).toEqual([]);
  });

  it("route groups of a scope add its messages", () => {
    const layouts: Record<string, string> = { admin: "src/app/(admin)/layout.tsx", adminMfa: "src/app/(admin-mfa)/layout.tsx", public: "src/app/(public)/layout.tsx", buyer: "src/app/(buyer)/layout.tsx" };
    for (const [scope, f] of Object.entries(layouts)) expect(fs.readFileSync(f, "utf8"), f).toContain(`scopeMessages(await getMessages(), "${scope}")`);
    expect(Object.keys(layouts).sort()).toEqual(Object.keys(MESSAGE_SCOPES).sort());
  });
});
