import { globSync, readFileSync } from "node:fs";
import path from "node:path";
import { validate } from "@scalar/openapi-parser";
import { describe, expect, it } from "vitest";
import { buildOpenApi } from "../build";
import { OPERATIONS } from "../registry";
import { routeFileFor, scanOperation } from "../scan-statuses";
import { buildAdminOpenApi, stableAdminOpenApi } from "./build";
import { ADMIN_OPERATIONS, type AdminOperation } from "./registry";

const root = process.cwd();
const read = (f: string) => readFileSync(path.join(root, f), "utf8");

/** Every admin operation that exists in the code: "GET /api/v1/admin/users/{id}". */
function realOperations(): string[] {
  const api = path.join(root, "src/app/api");
  const ops: string[] = [];
  for (const f of globSync("v1/admin/**/route.ts", { cwd: api })) {
    const route = `/api/${f.replace(/\\/g, "/").replace(/\/route\.ts$/, "")}`;
    for (const m of readFileSync(path.join(api, f), "utf8").matchAll(/export (?:async function|const) (GET|POST|PUT|PATCH|DELETE)\b/g)) {
      ops.push(`${m[1]} ${route.replace(/\[(\w+)\]/g, "{$1}")}`);
    }
  }
  return ops.sort();
}

/** The source of one exported method: its own top-level block plus the handler it wraps (`withAuthGuard(handleGET)`). */
function methodSource(src: string, method: string): string {
  const starts = [...src.matchAll(/^(?:export )?(?:async function|function|const|let) (\w+)/gm)].map((m) => ({ name: m[1], index: m.index }));
  const block = (name: string) => {
    const i = starts.findIndex((s) => s.name === name);
    return i < 0 ? "" : src.slice(starts[i].index, starts[i + 1]?.index ?? src.length);
  };
  const own = block(method);
  const wrapped = own.match(/with\w+\((?:[^()]*?,\s*)?(handle\w+)\)/)?.[1];
  return own + (wrapped ? block(wrapped) : "");
}

/** What the route's own code asks of the guard. */
function guardInCode(text: string, key: string): { access: AdminOperation["access"]; stepUp: NonNullable<AdminOperation["stepUp"]> } {
  const m = text.match(/requireAdmin\(.*?,\s*"(read|write)"(\s*,\s*\{\s*stepUp:\s*true\s*\})?\)/);
  if (m) return { access: m[1] as "read" | "write", stepUp: m[2] ? "always" : /mfaProblem\([^)]*stepUp:\s*true/.test(text) ? "apply" : "never" };
  if (/requireMfaSubject\(/.test(text)) return { access: "enroll", stepUp: "never" };
  throw new Error(`no guard found for ${key}`);
}

describe("admin OpenAPI document", () => {
  it("documents every admin route method (add new ones to src/lib/openapi/admin/registry.ts)", () => {
    expect(realOperations().filter((o) => !ADMIN_OPERATIONS[o])).toEqual([]);
  });

  it("documents nothing that no longer exists", () => {
    const real = new Set(realOperations());
    expect(Object.keys(ADMIN_OPERATIONS).filter((o) => !real.has(o))).toEqual([]);
  });

  it("every admin route file appears in the generated document", () => {
    const doc = buildAdminOpenApi() as { paths: Record<string, Record<string, unknown>> };
    const files = globSync("v1/admin/**/route.ts", { cwd: path.join(root, "src/app/api") }).map((f) => `/api/${f.replace(/\\/g, "/").replace(/\/route\.ts$/, "").replace(/\[(\w+)\]/g, "{$1}")}`);
    expect(files.length).toBeGreaterThan(30);
    expect(files.filter((p) => !doc.paths[p])).toEqual([]);
    expect(Object.keys(doc.paths).filter((p) => !files.includes(p))).toEqual([]);
  });

  it("the committed docs/openapi-admin.json is up to date (run `npm run openapi:write`)", () => {
    expect(read("docs/openapi-admin.json")).toBe(stableAdminOpenApi());
  });

  it("is a valid OpenAPI 3.1 document", async () => {
    const result = await validate(JSON.stringify(buildAdminOpenApi()));
    expect(result.errors ?? [], JSON.stringify(result.errors?.slice(0, 3))).toEqual([]);
    expect(result.valid).toBe(true);
  });

  it("states the access level and the step-up requirement the route code asks of the guard", () => {
    const wrong: string[] = [];
    for (const [key, op] of Object.entries(ADMIN_OPERATIONS)) {
      const { method, file } = routeFileFor(key);
      const code = guardInCode(methodSource(read(file), method), key);
      if (code.access !== op.access || code.stepUp !== (op.stepUp ?? "never")) wrong.push(`${key}: code says ${code.access}/${code.stepUp}, registry says ${op.access}/${op.stepUp ?? "never"}`);
    }
    expect(wrong).toEqual([]);
  });

  it("lists every error code a route answers with, and every status its code can produce", () => {
    const missing: string[] = [];
    const byFile = new Map<string, Set<string>>();
    for (const [key, op] of Object.entries(ADMIN_OPERATIONS)) {
      const { file } = routeFileFor(key);
      const set = byFile.get(file) ?? new Set<string>();
      for (const codes of Object.values(op.errors ?? {})) for (const c of codes) set.add(c);
      byFile.set(file, set);
      // Every status the scanner finds (apiError, NextResponse.json, helpers) is in the document.
      const doc = (buildAdminOpenApi() as { paths: Record<string, Record<string, { responses: Record<string, unknown> }>> }).paths[key.split(" ")[1]][key.split(" ")[0].toLowerCase()];
      for (const s of scanOperation(key, read).statuses.filter((x) => x >= 400)) if (!(String(s) in doc.responses)) missing.push(`${key}: status ${s}`);
    }
    for (const [file, set] of byFile) {
      for (const m of read(file).matchAll(/apiError\(\s*"([A-Z_]+)"/g)) if (!set.has(m[1])) missing.push(`${file}: code ${m[1]}`);
    }
    expect(missing).toEqual([]);
  });

  it("answers with a status that needs a hand-written entry only where the registry has one", () => {
    // A status computed at run time (a `map[res.reason]` table) is invisible to the scanner: the registry must list it.
    const unreviewed = Object.keys(ADMIN_OPERATIONS).filter((k) => scanOperation(k, read).dynamic.length > 0 && !ADMIN_OPERATIONS[k].errors);
    expect(unreviewed).toEqual([]);
  });

  it("every operation is described: summary, tag and a guard answer", () => {
    const doc = buildAdminOpenApi() as { paths: Record<string, Record<string, { summary: string; tags: string[]; responses: Record<string, unknown> }>> };
    for (const methods of Object.values(doc.paths)) for (const op of Object.values(methods)) {
      expect(op.summary.length).toBeGreaterThan(5);
      expect(op.tags.length).toBe(1);
      expect(op.responses["401"]).toBeDefined();
      expect(op.responses["403"]).toBeDefined();
    }
  });

  it("builds request bodies from the Zod schemas the routes validate with", () => {
    const doc = buildAdminOpenApi() as { paths: Record<string, Record<string, { requestBody?: { content: Record<string, { schema: { properties?: Record<string, unknown> } }> } }>> };
    const put = doc.paths["/api/v1/admin/settings"].put.requestBody!.content["application/json"].schema;
    expect(Object.keys(put.properties ?? {})).toEqual(expect.arrayContaining(["settings", "version", "reason"]));
    const decide = doc.paths["/api/v1/admin/disputes/{id}/decide"].post.requestBody!.content["application/json"].schema;
    expect(Object.keys(decide.properties ?? {})).toEqual(expect.arrayContaining(["winner", "note"]));
  });
});

describe("the admin API stays out of the public documentation", () => {
  it("the public document has no admin path and the public test list does not know the admin operations", () => {
    const pub = buildOpenApi() as { paths: Record<string, unknown> };
    expect(Object.keys(pub.paths).filter((p) => p.startsWith("/api/v1/admin"))).toEqual([]);
    expect(Object.keys(OPERATIONS).filter((o) => o.includes("/admin/"))).toEqual([]);
  });

  it("nothing in the app imports the admin registry or serves docs/openapi-admin.json", () => {
    const offenders: string[] = [];
    for (const f of globSync("**/*.{ts,tsx}", { cwd: path.join(root, "src") })) {
      if (f.startsWith("lib/openapi/") || /\.test\.tsx?$/.test(f)) continue;
      const text = readFileSync(path.join(root, "src", f), "utf8");
      if (/openapi\/admin|openapi-admin/.test(text)) offenders.push(f);
    }
    expect(offenders).toEqual([]);
    expect(existsPublic()).toBe(false);
  });
});

/** A copy under `public/` would be served to everyone. */
function existsPublic(): boolean {
  return globSync("public/**/openapi-admin*", { cwd: root }).length > 0;
}

describe("docs/security-routes.md agrees with the admin registry", () => {
  const doc = read("docs/security-routes.md");
  const rows = new Map<string, { methods: string[]; protection: string }>();
  for (const line of doc.split("\n")) {
    const m = line.match(/^\| `(\/api\/v1\/admin\/[^`]+)` \| ([^|]*) \| ([^|]*) \|/);
    if (m) rows.set(m[1], { methods: m[2].split(",").map((s) => s.trim()).sort(), protection: m[3].trim() });
  }
  const byPath = new Map<string, Array<[string, AdminOperation]>>();
  for (const [key, op] of Object.entries(ADMIN_OPERATIONS)) {
    const [method, p] = key.split(" ");
    const route = p.replace(/\{(\w+)\}/g, "[$1]");
    byPath.set(route, [...(byPath.get(route) ?? []), [method, op]]);
  }

  it("has a row for every admin route, with the same methods", () => {
    expect([...byPath.keys()].filter((r) => !rows.has(r))).toEqual([]);
    expect([...rows.keys()].filter((r) => !byPath.has(r))).toEqual([]);
    for (const [route, ops] of byPath) expect(rows.get(route)!.methods, route).toEqual(ops.map((o) => o[0]).sort());
  });

  it("says the same about step-up and the read-only demo admin", () => {
    const wrong: string[] = [];
    for (const [route, ops] of byPath) {
      const text = rows.get(route)!.protection;
      const needsStepUp = ops.some(([, o]) => o.stepUp && o.stepUp !== "never");
      const refusesDemo = ops.some(([, o]) => o.access !== "read");
      if (/step-up/.test(text) !== needsStepUp) wrong.push(`${route}: step-up ${needsStepUp ? "missing from" : "should not be in"} "${text}"`);
      if (/read-only demo admin refused/.test(text) !== refusesDemo) wrong.push(`${route}: demo admin ${refusesDemo ? "refusal missing from" : "refusal should not be in"} "${text}"`);
      if (!/^admin/.test(text)) wrong.push(`${route}: protection should start with "admin": "${text}"`);
    }
    expect(wrong).toEqual([]);
  });
});
