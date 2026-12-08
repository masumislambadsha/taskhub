import { z } from "zod";
import { OPERATIONS, type Auth, type Operation } from "./registry";
import { errorBody, problemBody, type ResponseSpec } from "./responses";

const HEADERS_IDEMPOTENCY = {
  name: "Idempotency-Key",
  in: "header",
  required: false,
  description: "A unique value per intended action. A repeat of the same request returns the stored answer instead of running again (for 10 minutes).",
  schema: { type: "string" },
};

const AUTH_TEXT: Record<Auth, string> = {
  public: "No sign-in needed.",
  session: "Signed-in user (session cookie, or bearer token for the mobile app).",
  worker: "A signed-in worker.",
  buyer: "A signed-in buyer.",
  staff: "A full admin with two-factor. Internal; listed so the API is fully described.",
  bearer: "A bearer token from the mobile sign-in.",
  apiKey: "An API key as `Authorization: Bearer th_live_...`, with the scope named in the notes. Errors use the RFC 9457 `application/problem+json` format.",
};

/** Zod writes `additionalProperties: {}` for a loose object; say `true`, which is what it means. */
function allowExtra(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(allowExtra);
  if (node && typeof node === "object") {
    return Object.fromEntries(
      Object.entries(node).map(([k, v]) => [k, k === "additionalProperties" && v && typeof v === "object" && !Array.isArray(v) && Object.keys(v).length === 0 ? true : allowExtra(v)]),
    );
  }
  return node;
}

function jsonSchema(schema: z.ZodType, io: "input" | "output" = "input"): Record<string, unknown> {
  const out = z.toJSONSchema(schema, { target: "draft-2020-12", unrepresentable: "any", io }) as Record<string, unknown>;
  delete out.$schema;
  return allowExtra(out) as Record<string, unknown>;
}

const GENERIC_ERRORS: Record<string, string> = {
  "400": "The request was not valid.",
  "401": "Not signed in.",
  "403": "Signed in, but not allowed.",
  "429": "Rate limited. See the Retry-After header.",
};

/** The success answer, and the extra statuses an operation documents, from its `response` spec. */
function responseObjects(spec: ResponseSpec | undefined) {
  const out: Record<string, unknown> = {};
  const status = String(spec?.status ?? 200);
  if (!spec) {
    out["200"] = { description: "Success. The body is JSON." };
    return out;
  }
  const type = spec.contentType ?? "application/json";
  out[status] = {
    description: spec.description ?? "Success.",
    ...(spec.schema ? { content: { [type]: { schema: jsonSchema(spec.schema, "output") } } } : {}),
  };
  for (const [code, extra] of Object.entries(spec.also ?? {})) {
    out[code] = { description: extra.description, content: { [extra.contentType ?? "application/json"]: { schema: jsonSchema(extra.schema, "output") } } };
  }
  return out;
}

function pathParams(path: string) {
  return [...path.matchAll(/\{(\w+)\}/g)].map((m) => ({ name: m[1], in: "path", required: true, schema: { type: "string" } }));
}

function operationObject(key: string, op: Operation) {
  const [method, path] = key.split(" ");
  const security = op.auth === "public" ? [] : op.auth === "bearer" ? [{ bearerAuth: [] }] : op.auth === "apiKey" ? [{ apiKeyAuth: [] }] : [{ sessionCookie: [] }, { bearerAuth: [] }];
  const errorContent = op.auth === "apiKey" ? { "application/problem+json": { schema: { $ref: "#/components/schemas/Problem" } } } : { "application/json": { schema: { $ref: "#/components/schemas/Error" } } };
  const parameters = [
    ...pathParams(path),
    ...Object.entries(op.query ?? {}).map(([name, description]) => ({ name, in: "query", required: false, description, schema: { type: "string" } })),
    ...(op.idempotent ? [HEADERS_IDEMPOTENCY] : []),
  ];
  const requestBody = op.upload
    ? { required: true, content: { "multipart/form-data": { schema: { type: "object", properties: { [path.includes("imgbb") ? "image" : "file"]: { type: "string", format: "binary" } } } } } }
    : op.body
      ? { required: true, content: { "application/json": { schema: jsonSchema(op.body) } } }
      : undefined;
  const errors: Record<string, unknown> = {
    "400": { description: GENERIC_ERRORS["400"], content: errorContent },
    ...(op.auth !== "public" ? { "401": { description: GENERIC_ERRORS["401"], content: errorContent } } : {}),
    ...(["worker", "buyer", "staff", "apiKey"].includes(op.auth) ? { "403": { description: GENERIC_ERRORS["403"], content: errorContent } } : {}),
    "429": { description: GENERIC_ERRORS["429"], headers: { "Retry-After": { schema: { type: "integer" } } }, content: errorContent },
  };
  return [
    method.toLowerCase(),
    {
      tags: [op.tag],
      summary: op.summary,
      description: [AUTH_TEXT[op.auth], op.notes].filter(Boolean).join(" "),
      operationId: `${method.toLowerCase()}${path.replace(/\/api\/|[{}]/g, "").split("/").map((p) => p[0].toUpperCase() + p.slice(1)).join("")}`,
      ...(parameters.length ? { parameters } : {}),
      ...(requestBody ? { requestBody } : {}),
      security,
      responses: { ...errors, ...responseObjects(op.response) },
      ...(op.auth === "staff" ? { "x-internal": true } : {}),
    },
  ] as const;
}

/** The OpenAPI 3.1 document, generated from the registry and the Zod schemas the routes use. */
export function buildOpenApi(): Record<string, unknown> {
  const paths: Record<string, Record<string, unknown>> = {};
  for (const key of Object.keys(OPERATIONS).sort()) {
    const path = key.split(" ")[1];
    const [method, obj] = operationObject(key, OPERATIONS[key]);
    (paths[path] ??= {})[method] = obj;
  }
  return {
    openapi: "3.1.0",
    info: {
      title: "TaskHub API",
      version: "1.0.0",
      description:
        "The HTTP API behind the TaskHub web and mobile apps. Money moves only through the coin ledger; calls that move coins accept an Idempotency-Key header. Request bodies are generated from the same Zod schemas the routes validate with where those are shared; the help, dispute and payment bodies are described here by hand. Responses are described field by field for the operations that have a schema (see each operation); where a row is sent as stored, the listed fields are stable and others may appear. Operations without a response schema are described by status only.",
    },
    servers: [{ url: "/", description: "This server" }],
    tags: [...new Set(Object.values(OPERATIONS).map((o) => o.tag))].sort().map((name) => ({ name })),
    paths,
    components: {
      securitySchemes: {
        sessionCookie: { type: "apiKey", in: "cookie", name: "authjs.session-token", description: "The browser session cookie (named __Secure-authjs.session-token over HTTPS)." },
        bearerAuth: { type: "http", scheme: "bearer", description: "The token from POST /api/v1/auth/login." },
        apiKeyAuth: { type: "http", scheme: "bearer", bearerFormat: "th_live_<64 hex characters>", description: "An API key made on the Developers screen or by POST /api/v1/api-keys." },
      },
      schemas: {
        Problem: jsonSchema(problemBody, "output"),
        Error: jsonSchema(errorBody, "output"),
      },
    },
  };
}
