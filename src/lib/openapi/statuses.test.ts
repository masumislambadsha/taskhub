import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { buildOpenApi } from "./build";
import { OPERATIONS } from "./registry";
import { ROUTE_STATUSES } from "./route-statuses";
import { callArgs, scanOperation, scanRouteSource } from "./scan-statuses";
import { expectedErrorStatuses, PROXY_BODY_STATUSES, REVIEWED_DYNAMIC } from "./statuses";

const read = (file: string) => readFileSync(file, "utf8");
type Doc = { paths: Record<string, Record<string, { responses: Record<string, unknown> }>> };
const doc = buildOpenApi() as Doc;
const documented = (key: string) => {
  const [method, path] = key.split(" ");
  return Object.keys(doc.paths[path][method.toLowerCase()].responses).map(Number);
};

describe("OpenAPI statuses follow the route code", () => {
  const keys = Object.keys(OPERATIONS).sort();

  it("every documented operation has a route handler to read", () => {
    for (const key of keys) expect(() => scanOperation(key, read), key).not.toThrow();
  });

  it.each(keys)("%s: every status the code can answer with is in its OpenAPI responses", (key) => {
    const scan = scanOperation(key, read);
    const hasBody = !!OPERATIONS[key].body || !!OPERATIONS[key].upload;
    const inCode = [...new Set([...scan.statuses, ...expectedErrorStatuses(key, scan, hasBody)])];
    const inDoc = documented(key);
    expect(inCode.filter((s) => !inDoc.includes(s)), `${key} answers with a status the document does not list`).toEqual([]);
  });

  it.each(keys)("%s: the document lists no error status the code cannot answer with", (key) => {
    const scan = scanOperation(key, read);
    const hasBody = !!OPERATIONS[key].body || !!OPERATIONS[key].upload;
    const fromCode = expectedErrorStatuses(key, scan, hasBody);
    // A status described by the operation's own response spec (`also`) is checked by responses.test.ts against real handler output.
    const own = Object.keys(OPERATIONS[key].response?.also ?? {}).map(Number);
    const extra = documented(key).filter((s) => s >= 400 && !fromCode.includes(s) && !own.includes(s));
    expect(extra, `${key} lists a status that no code path returns`).toEqual([]);
  });

  it("a success status in the code is the one the operation documents", () => {
    for (const key of keys) {
      const scan = scanOperation(key, read);
      const success = String(OPERATIONS[key].response?.status ?? 200);
      for (const s of scan.statuses.filter((x) => x < 400)) {
        // The health probe answers 200 or 503 from one expression; every other 2xx in the code must be the documented one.
        expect(documented(key), `${key} returns ${s}`).toContain(s);
        if (s !== 200) expect(String(s), key).toBe(success);
      }
    }
  });

  it("route-statuses.ts is what the scanner computes (run `npm run openapi:statuses`)", () => {
    const computed = Object.fromEntries(
      keys.map((k) => [k, expectedErrorStatuses(k, scanOperation(k, read), !!OPERATIONS[k].body || !!OPERATIONS[k].upload)]),
    );
    expect(Object.fromEntries(Object.entries(ROUTE_STATUSES).map(([k, v]) => [k, [...v]]))).toEqual(computed);
  });

  it("every computed status (not a number written in the code) has a hand-reviewed entry, and every entry is still needed", () => {
    const withDynamic = keys.filter((k) => scanOperation(k, read).dynamic.length > 0);
    expect(withDynamic.filter((k) => !REVIEWED_DYNAMIC[k]), "computed status without a reviewed entry in statuses.ts").toEqual([]);
    expect(Object.keys(REVIEWED_DYNAMIC).filter((k) => !withDynamic.includes(k)), "reviewed entry for a route with no computed status").toEqual([]);
  });

  it("does not list an error that was invented: 429, 403 and 401 appear only where the code can answer with them", () => {
    // Public, read-only routes that never check the session or a limit must not claim to.
    for (const key of ["GET /api/v1/categories", "GET /api/v1/leaderboard", "GET /api/v1/payments/packages", "GET /api/health", "GET /api/openapi"]) {
      expect(documented(key).filter((s) => s >= 400 && s !== 503), key).toEqual([]);
    }
    expect(documented("POST /api/v1/contact")).toEqual(expect.arrayContaining([201, 400, 429]));
    expect(documented("POST /api/v1/contact")).not.toContain(401);
  });

  it("body routes list the proxy's size statuses, and the proxy really sends them", () => {
    for (const s of PROXY_BODY_STATUSES) expect(documented("POST /api/v1/contact")).toContain(s);
    const proxy = read("src/lib/body-limits.ts");
    for (const s of PROXY_BODY_STATUSES) expect(proxy).toContain(String(s));
  });

  it("error bodies use the website's error schema, and the API-key routes use problem+json", () => {
    const web = doc.paths["/api/v1/contact"].post.responses["429"] as { content: Record<string, { schema: { $ref: string } }> };
    expect(web.content["application/json"].schema.$ref).toBe("#/components/schemas/Error");
    const key = doc.paths["/api/v1/external/tasks"].post.responses["401"] as { content: Record<string, { schema: { $ref: string } }> };
    expect(key.content["application/problem+json"].schema.$ref).toBe("#/components/schemas/Problem");
  });
});

describe("the status scanner", () => {
  it("reads literals from apiError, problem and response constructors", () => {
    const src = `
export async function POST(req) {
  if (x) return apiError("A", 401);
  if (y) return problem(404, "nf", "Not found");
  if (z) return NextResponse.json({ error: 1 }, { status: 409, headers: {} });
  return new Response(null, { status: 204 });
}`;
    expect(scanRouteSource(src).POST).toEqual({ statuses: [204, 401, 404, 409], dynamic: [] });
  });

  it("follows the handler a wrapper names, and keeps methods apart", () => {
    const src = `
async function handleGET() { return apiError("A", 404); }
async function handlePOST() { return apiError("B", 409); }
export const GET = withAuthGuard(handleGET);
export const POST = withAuthGuard(handlePOST);`;
    const r = scanRouteSource(src);
    expect(r.GET.statuses).toEqual([404, 503]);
    expect(r.POST.statuses).toEqual([409, 503]);
  });

  it("knows the shared helpers' statuses", () => {
    const r = scanRouteSource(`export async function POST(req) { const l = await consume(); if (!l.ok) return rateLimitedResponse(1); const t = rejectOversizedBody(req); }`);
    expect(r.POST.statuses).toEqual([400, 411, 413, 429]);
  });

  it("reports a computed status instead of guessing it", () => {
    const r = scanRouteSource(`export async function POST() { const [code, status] = map[x]; return apiError(code, status); }`);
    expect(r.POST.statuses).toEqual([]);
    expect(r.POST.dynamic).toHaveLength(1);
    expect(r.POST.dynamic[0]).toMatch(/apiError with status status/);
  });

  it("splits call arguments at top-level commas only", () => {
    const s = `f(a, g(b, c), "x,y", { k: [1, 2] })`;
    expect(callArgs(s, 1)).toEqual(["a", "g(b, c)", '"x,y"', "{ k: [1, 2] }"]);
  });

  it("is the check that would catch a new status: a route answering 418 is found", () => {
    expect(scanRouteSource(`export function GET() { return apiError("T", 418); }`).GET.statuses).toContain(418);
  });
});
