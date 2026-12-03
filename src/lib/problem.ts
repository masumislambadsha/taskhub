import { NextResponse } from "next/server";

/**
 * An error answer in the RFC 9457 "problem details" format: `application/problem+json` with a
 * stable `code` clients can switch on, a short `title`, the HTTP `status` and a human `detail`.
 */
export function problem(status: number, code: string, title: string, detail?: string, extra: Record<string, unknown> = {}, headers: Record<string, string> = {}): NextResponse {
  return new NextResponse(JSON.stringify({ type: `urn:taskhub:problem:${code}`, title, status, ...(detail ? { detail } : {}), code, ...extra }), {
    status,
    headers: { "content-type": "application/problem+json", ...headers },
  });
}
