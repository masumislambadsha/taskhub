import { z } from "zod";

/**
 * Parsing and cleaning of Content-Security-Policy violation reports (roadmap 4.6, docs/security.md).
 *
 * Browsers send a report in one of two shapes to the same endpoint:
 *
 * - **`report-uri`** (older, `Content-Type: application/csp-report`): `{ "csp-report": { "document-uri", "blocked-uri", ... } }`
 * - **`report-to`** (Reporting API, `Content-Type: application/reports+json`): an array of
 *   `{ type: "csp-violation", url, body: { documentURL, blockedURL, effectiveDirective, ... } }`
 *
 * Both are turned into one `CspViolation`. The endpoint is public and anyone can post to it, so what
 * comes out is a small fixed set of short strings: URLs lose their query string, fragment and
 * credentials (they can carry tokens and reset links), the `script-sample` is dropped (it is a slice
 * of page source), and nothing is kept that was not asked for.
 */

export const MAX_REPORTS = 20;
const MAX_URL = 200;
const MAX_TEXT = 60;

/** The directives a violation can name; anything else is counted as `other` so a sender cannot create unlimited metric labels. */
const KNOWN_DIRECTIVES = new Set([
  "default-src", "script-src", "script-src-elem", "script-src-attr", "style-src", "style-src-elem", "style-src-attr",
  "img-src", "font-src", "connect-src", "media-src", "object-src", "frame-src", "child-src", "worker-src", "manifest-src",
  "base-uri", "form-action", "frame-ancestors", "navigate-to", "require-trusted-types-for", "trusted-types", "sandbox",
]);

export interface CspViolation {
  /** `script-src-elem`, `img-src`, ... or `other`. */
  directive: string;
  /** `enforce` or `report` (report-only). */
  disposition: "enforce" | "report";
  /** What was blocked: a URL without query or fragment, or a keyword such as `inline`, `eval`, `data:`. */
  blocked: string;
  /** The page the violation happened on, without query or fragment. */
  document: string;
  /** The script file that caused it, if any, without query or fragment. */
  source?: string;
  line?: number;
  column?: number;
  /** Which of the two report formats carried it. */
  format: "report-uri" | "report-to";
}

const text = z.string().max(4096);
const num = z.number().int().min(0).max(10_000_000);

/** The legacy body. Unknown keys are dropped, and fields browsers leave out are optional. */
const legacySchema = z.object({
  "csp-report": z.object({
    "document-uri": text.optional(),
    "blocked-uri": text.optional(),
    "violated-directive": text.optional(),
    "effective-directive": text.optional(),
    disposition: text.optional(),
    "source-file": text.optional(),
    "line-number": num.optional(),
    "column-number": num.optional(),
  }),
});

const reportBody = z.object({
  documentURL: text.optional(),
  blockedURL: text.optional(),
  effectiveDirective: text.optional(),
  disposition: text.optional(),
  sourceFile: text.nullish(),
  lineNumber: num.nullish(),
  columnNumber: num.nullish(),
});

/** One entry of a Reporting API array. Other report types (deprecation, intervention, ...) are valid but ignored. */
const reportEntry = z.object({
  type: z.string().max(60),
  url: text.optional(),
  body: z.unknown().optional(),
});
const reportingSchema = z.array(reportEntry).min(1).max(MAX_REPORTS);

/** Keywords the browsers use instead of a URL; they are kept as they are. */
const KEYWORDS = new Set(["inline", "eval", "wasm-eval", "self", "trusted-types-policy", "trusted-types-sink", "data", "blob", "mediastream", "filesystem"]);

/**
 * A URL reduced to scheme, host and path: no username, password, query or fragment.
 * Schemes that carry their content in the URL (`data:`, `blob:`, `javascript:`) are cut down to the scheme.
 */
export function cleanUrl(value: string | null | undefined): string {
  const v = (value ?? "").trim();
  if (!v) return "";
  if (KEYWORDS.has(v)) return v;
  try {
    const u = new URL(v);
    if (u.protocol === "http:" || u.protocol === "https:" || u.protocol === "ws:" || u.protocol === "wss:") {
      return `${u.protocol}//${u.host}${u.pathname}`.slice(0, MAX_URL);
    }
    return u.protocol; // data:, blob:, javascript:, about:, chrome-extension: ... : the rest may be content
  } catch {
    return "invalid";
  }
}

function cleanDirective(value: string | undefined): string {
  // "script-src-elem 'self' 'nonce-...'" (the legacy violated-directive carries the whole directive) -> its name.
  const name = (value ?? "").trim().split(/\s+/)[0]?.toLowerCase().slice(0, MAX_TEXT) ?? "";
  return KNOWN_DIRECTIVES.has(name) ? name : "other";
}

function disposition(value: string | undefined): "enforce" | "report" {
  return value === "report" ? "report" : "enforce";
}

function position(n: number | null | undefined): number | undefined {
  return typeof n === "number" ? n : undefined;
}

export type CspParse =
  | { ok: true; violations: CspViolation[]; ignored: number }
  | { ok: false; reason: "content_type" | "json" | "shape" };

/** The content types a browser uses for a violation report (parameters such as `; charset=utf-8` are ignored). */
export function isReportContentType(header: string | null): boolean {
  const type = (header ?? "").split(";")[0].trim().toLowerCase();
  return type === "application/csp-report" || type === "application/reports+json" || type === "application/json";
}

/** Turns a request body into violations, or says why it is not a report. Never throws. */
export function parseCspReport(contentType: string | null, rawBody: string): CspParse {
  if (!isReportContentType(contentType)) return { ok: false, reason: "content_type" };
  let json: unknown;
  try {
    json = JSON.parse(rawBody);
  } catch {
    return { ok: false, reason: "json" };
  }

  const legacy = legacySchema.safeParse(json);
  if (legacy.success) {
    const r = legacy.data["csp-report"];
    return {
      ok: true,
      ignored: 0,
      violations: [
        {
          directive: cleanDirective(r["effective-directive"] ?? r["violated-directive"]),
          disposition: disposition(r.disposition),
          blocked: cleanUrl(r["blocked-uri"]) || "unknown",
          document: cleanUrl(r["document-uri"]),
          source: cleanUrl(r["source-file"]) || undefined,
          line: r["line-number"],
          column: r["column-number"],
          format: "report-uri",
        },
      ],
    };
  }

  const reports = reportingSchema.safeParse(json);
  if (!reports.success) return { ok: false, reason: "shape" };
  const violations: CspViolation[] = [];
  let ignored = 0;
  for (const entry of reports.data) {
    if (entry.type !== "csp-violation") {
      ignored++;
      continue;
    }
    const body = reportBody.safeParse(entry.body);
    if (!body.success) return { ok: false, reason: "shape" };
    const b = body.data;
    violations.push({
      directive: cleanDirective(b.effectiveDirective),
      disposition: disposition(b.disposition),
      blocked: cleanUrl(b.blockedURL) || "unknown",
      document: cleanUrl(b.documentURL ?? entry.url),
      source: cleanUrl(b.sourceFile) || undefined,
      line: position(b.lineNumber),
      column: position(b.columnNumber),
      format: "report-to",
    });
  }
  return { ok: true, violations, ignored };
}
