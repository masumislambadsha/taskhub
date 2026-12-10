import { NextRequest } from "next/server";
import { apiError } from "@/lib/api-errors";
import { CSP_REPORT_BODY_LIMIT, rejectOversizedBody } from "@/lib/body-limits";
import { parseCspReport } from "@/lib/csp-report";
import { logger } from "@/lib/logger";
import { countCspViolation } from "@/lib/metrics";
import { clientIp, consume, rateLimitedResponse } from "@/lib/ratelimit";

/**
 * Content-Security-Policy violation reports (roadmap 4.6). Public by design: browsers send these
 * without cookies or tokens. Accepts `application/csp-report` (report-uri) and
 * `application/reports+json` (report-to). Each violation is logged as one structured warning and
 * counted in `taskhub_csp_violations_total`; nothing is stored. URLs lose their query string, so no
 * token in a page address reaches the logs.
 *
 * 204 for every well-formed report (even a type we ignore), 400 for anything else, 429 over the
 * limit (browsers do not retry reports, so a refused one is simply dropped).
 */
export async function POST(req: NextRequest) {
  const limit = await consume("csp_report", clientIp(req.headers));
  if (!limit.ok) return rateLimitedResponse(limit.retryAfterSeconds);

  const tooBig = rejectOversizedBody(req, CSP_REPORT_BODY_LIMIT);
  if (tooBig) return tooBig;

  let raw: string;
  try {
    raw = await req.text();
  } catch {
    return apiError("VALIDATION_FAILED", 400);
  }
  // Content-Length can be missing on an empty request, and Node never reads past it, but check what was read too.
  if (raw.length > CSP_REPORT_BODY_LIMIT) return apiError("VALIDATION_FAILED", 400);

  const parsed = parseCspReport(req.headers.get("content-type"), raw);
  if (!parsed.ok) return apiError("VALIDATION_FAILED", 400);

  for (const v of parsed.violations) {
    countCspViolation(v.directive, v.disposition);
    logger.warn({ event: "csp_violation", ...v }, "CSP violation reported by a browser");
  }
  return new Response(null, { status: 204 });
}
