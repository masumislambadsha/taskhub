import { globSync, readFileSync } from "node:fs";
import path from "node:path";
import { validate } from "@scalar/openapi-parser";
import { describe, expect, it } from "vitest";
import { buildOpenApi } from "./build";
import { EXCLUDED, INTERNAL_PREFIXES, OPERATIONS } from "./registry";
import { stableOpenApi } from "./stable";

/** Every operation that exists in the code: "GET /api/v1/tasks/{id}". */
function realOperations(): string[] {
  const root = path.join(process.cwd(), "src/app/api");
  const ops: string[] = [];
  for (const f of globSync("**/route.ts", { cwd: root })) {
    const route = `/api/${f.replace(/\\/g, "/").replace(/\/route\.ts$/, "")}`;
    if (EXCLUDED[route] || INTERNAL_PREFIXES.some((p) => route.startsWith(p))) continue;
    const src = readFileSync(path.join(root, f), "utf8");
    for (const m of src.matchAll(/export (?:async function|const) (GET|POST|PUT|PATCH|DELETE)\b/g)) {
      ops.push(`${m[1]} ${route.replace(/\[(\w+)\]/g, "{$1}")}`);
    }
  }
  return ops.sort();
}

describe("OpenAPI document", () => {
  it("documents every public operation in the code (add new routes to src/lib/openapi/registry.ts)", () => {
    expect(realOperations().filter((o) => !OPERATIONS[o])).toEqual([]);
  });

  it("documents nothing that no longer exists", () => {
    const real = new Set(realOperations());
    expect(Object.keys(OPERATIONS).filter((o) => !real.has(o))).toEqual([]);
  });

  it("the committed docs/openapi.json is up to date (run `npm run openapi:write`)", () => {
    const committed = readFileSync(path.join(process.cwd(), "docs/openapi.json"), "utf8");
    expect(committed).toBe(stableOpenApi());
  });

  it("is a valid OpenAPI 3.1 document", async () => {
    const result = await validate(JSON.stringify(buildOpenApi()));
    expect(result.errors ?? [], JSON.stringify(result.errors?.slice(0, 3))).toEqual([]);
    expect(result.valid).toBe(true);
  });

  it("builds request bodies from the very schemas the routes validate with", () => {
    const doc = buildOpenApi() as { paths: Record<string, Record<string, { requestBody?: { content: Record<string, { schema: { properties?: Record<string, unknown>; required?: string[] } }> } }>> };
    const task = doc.paths["/api/v1/tasks"].post.requestBody!.content["application/json"].schema;
    expect(Object.keys(task.properties ?? {})).toEqual(expect.arrayContaining(["title", "details", "requiredWorkers", "payableAmount", "minLevel", "minSeconds"]));
    expect(task.required).toEqual(expect.arrayContaining(["title", "requiredWorkers", "payableAmount"]));
    const sub = doc.paths["/api/v1/submissions"].post.requestBody!.content["application/json"].schema;
    expect(Object.keys(sub.properties ?? {})).toEqual(expect.arrayContaining(["details", "proofLinks"]));
    const reg = doc.paths["/api/v1/auth/register"].post.requestBody!.content["application/json"].schema;
    expect(Object.keys(reg.properties ?? {})).toEqual(expect.arrayContaining(["email", "password", "role"]));
  });

  it("marks protected operations with security and public ones without, and money-moving ones with an Idempotency-Key", () => {
    const doc = buildOpenApi() as { paths: Record<string, Record<string, { security: unknown[]; parameters?: Array<{ name: string }> }>> };
    expect(doc.paths["/api/v1/categories"].get.security).toEqual([]);
    expect(doc.paths["/api/v1/auth/login"].post.security).toEqual([]);
    expect(doc.paths["/api/v1/submissions"].post.security.length).toBeGreaterThan(0);
    for (const [p, m] of [["/api/v1/tasks", "post"], ["/api/v1/submissions", "post"], ["/api/v1/withdrawals", "post"]] as const) {
      expect(doc.paths[p][m].parameters?.some((x) => x.name === "Idempotency-Key"), `${m} ${p}`).toBe(true);
    }
  });

  it("describes path parameters", () => {
    const doc = buildOpenApi() as { paths: Record<string, Record<string, { parameters?: Array<{ name: string; in: string; required: boolean }> }>> };
    expect(doc.paths["/api/v1/tasks/{id}"].get.parameters).toEqual([{ name: "id", in: "path", required: true, schema: { type: "string" } }]);
  });
});
