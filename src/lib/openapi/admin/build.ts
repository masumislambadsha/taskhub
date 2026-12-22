import { readFileSync } from "node:fs";
import { z } from "zod";
import { errorBody } from "../responses";
import { scanOperation } from "../scan-statuses";
import { PROXY_BODY_STATUSES, STATUS_TEXT } from "../statuses";
import { ADMIN_OPERATIONS, type AdminOperation } from "./registry";

/**
 * Builds the admin OpenAPI 3.1 document (`docs/openapi-admin.json`). Unlike the public builder this one reads the route
 * sources (to list the statuses each handler can answer with), so it runs in the script and the tests, never in the app.
 */

/** What the guard (`requireAdmin` in `src/lib/admin-guard.ts` and `roles.ts`) answers with, as [status, code, text]. */
export function guardAnswers(op: AdminOperation): Array<[number, string, string]> {
  const out: Array<[number, string, string]> = [
    [401, "UNAUTHORIZED", "Not signed in, or not an admin."],
    [403, "MFA_SETUP_REQUIRED", "This admin has not set up two-factor yet (see Two-factor)."],
  ];
  if (op.access !== "enroll") out.push([403, "MFA_REQUIRED", "Two-factor was not proved in this login. Call `POST /api/v1/admin/mfa/verify`."]);
  if (op.stepUp && op.stepUp !== "never") out.push([403, "STEP_UP_REQUIRED", "A two-factor code is needed within the last 15 minutes. Call `POST /api/v1/admin/mfa/verify`, then repeat the request."]);
  if (op.access !== "read") out.push([403, "DEMO_READ_ONLY", "The read-only demo admin cannot do this."]);
  return out;
}

function jsonSchema(schema: z.ZodType, io: "input" | "output"): Record<string, unknown> {
  const out = z.toJSONSchema(schema, { target: "draft-2020-12", unrepresentable: "any", io }) as Record<string, unknown>;
  delete out.$schema;
  return out;
}

function stepUpText(op: AdminOperation): string {
  if (op.stepUp === "always") return "Needs a two-factor code entered in the last 15 minutes (step-up).";
  if (op.stepUp === "apply") return "A dry run needs no step-up; a call that changes data (`apply=1`) needs a two-factor code entered in the last 15 minutes.";
  return "";
}

function accessText(op: AdminOperation): string {
  if (op.access === "read") return "Admin role. The read-only demo admin may call it.";
  if (op.access === "enroll") return "Full admin (the demo admin is refused). Used to set up and prove two-factor, so it cannot need a step-up code itself.";
  return "Full admin only. The read-only demo admin gets 403 `DEMO_READ_ONLY`.";
}

/** Every status the handler of `key` can answer with, from its source plus what the registry lists by hand. */
export function statusesFor(key: string, op: AdminOperation, read: (f: string) => string = (f) => readFileSync(f, "utf8")): number[] {
  const scan = scanOperation(key, read);
  const all = new Set<number>([...scan.statuses, ...Object.keys(op.errors ?? {}).map(Number), ...guardAnswers(op).map((g) => g[0]), ...(op.body ? PROXY_BODY_STATUSES : [])]);
  return [...all].filter((s) => s >= 400).sort((a, b) => a - b);
}

function operationObject(key: string, op: AdminOperation, read: (f: string) => string) {
  const [method, path] = key.split(" ");
  const parameters = [
    ...[...path.matchAll(/\{(\w+)\}/g)].map((m) => ({ name: m[1], in: "path", required: true, schema: { type: "string" } })),
    ...Object.entries(op.query ?? {}).map(([name, description]) => ({ name, in: "query", required: false, description, schema: { type: "string" } })),
  ];
  const success = op.response || !op.contentType
    ? { description: "Success.", ...(op.response ? { content: { "application/json": { schema: jsonSchema(op.response, "output") } } } : {}) }
    : { description: "Success.", content: { [op.contentType]: { schema: { type: "string" } } } };
  const guard = guardAnswers(op);
  const responses: Record<string, unknown> = { "200": success };
  for (const status of statusesFor(key, op, read)) {
    const codes = [...guard.filter((g) => g[0] === status).map((g) => g[1]), ...(op.errors?.[status] ?? [])];
    const lines = guard.filter((g) => g[0] === status).map((g) => `\`${g[1]}\`: ${g[2]}`);
    responses[String(status)] = {
      description: [STATUS_TEXT[status] ?? `Error ${status}.`, ...lines].join(" "),
      ...(codes.length ? { "x-error-codes": [...new Set(codes)] } : {}),
      ...(status === 429 || status === 503 ? { headers: { "Retry-After": { schema: { type: "integer" } } } } : {}),
      content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } },
    };
  }
  return [
    method.toLowerCase(),
    {
      tags: [op.tag],
      summary: op.summary,
      description: [accessText(op), stepUpText(op), op.notes].filter(Boolean).join(" "),
      operationId: `admin${method[0] + method.slice(1).toLowerCase()}${path.replace(/\/api\/v1\/admin\/?|[{}]/g, "").split("/").filter(Boolean).map((p) => p[0].toUpperCase() + p.slice(1)).join("")}`,
      ...(parameters.length ? { parameters } : {}),
      ...(op.body ? { requestBody: { required: true, content: { "application/json": { schema: jsonSchema(op.body, "input") } } } } : {}),
      security: [{ sessionCookie: [] }],
      responses,
      "x-admin-access": op.access === "read" ? "admin or demo admin (read-only)" : "full admin",
      "x-step-up": op.stepUp ?? "never",
      "x-audit-actions": op.audit ?? [],
    },
  ] as const;
}

export function buildAdminOpenApi(read: (f: string) => string = (f) => readFileSync(f, "utf8")): Record<string, unknown> {
  const paths: Record<string, Record<string, unknown>> = {};
  for (const key of Object.keys(ADMIN_OPERATIONS).sort()) {
    const path = key.split(" ")[1];
    const [method, obj] = operationObject(key, ADMIN_OPERATIONS[key], read);
    (paths[path] ??= {})[method] = obj;
  }
  return {
    openapi: "3.1.0",
    info: {
      title: "TaskHub admin API",
      version: "1.0.0",
      description:
        "INTERNAL. The HTTP API behind the admin screens (`/api/v1/admin/*`). It is not part of the public API (`docs/openapi.json`), is not served by the app and is not on the Swagger page; this file is kept in the repository for the people who run the platform. See `docs/admin-api.md` for the guide. Every call needs a signed-in admin whose two-factor was proved in this login; actions on money, roles and accounts also need a code entered in the last 15 minutes (step-up). The read-only demo admin can call only the operations marked `x-admin-access: admin or demo admin (read-only)`. Every change is written to the audit log (`x-audit-actions`). Request bodies come from the Zod schemas the routes use where there are any; for the routes that check fields by hand the body is written to match the checks. Responses are described only where the shape is fixed; the others are JSON as stored.",
    },
    servers: [{ url: "/", description: "This server" }],
    tags: [...new Set(Object.values(ADMIN_OPERATIONS).map((o) => o.tag))].map((name) => ({ name })),
    paths,
    components: {
      securitySchemes: {
        sessionCookie: { type: "apiKey", in: "cookie", name: "authjs.session-token", description: "The admin's browser session cookie (named __Secure-authjs.session-token over HTTPS). Two-factor and step-up are tracked per login session." },
      },
      schemas: { Error: jsonSchema(errorBody, "output") },
    },
  };
}

export function stableAdminOpenApi(): string {
  return `${JSON.stringify(buildAdminOpenApi(), null, 2)}\n`;
}
