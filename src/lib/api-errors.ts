import { NextResponse } from "next/server";
import { ERROR_SENTENCES, type ErrorCode } from "./error-codes";

/**
 * An error answer: `error` keeps the English sentence for API clients, `code` is the stable machine code the app
 * translates (`errors.*` in messages/{en,bn}.json). `extra` adds fields; `extra.error` replaces the sentence when a
 * route has a more specific one, and `extra.params` fills placeholders in the translated text.
 */
export function apiError(code: ErrorCode, status: number, extra: Record<string, unknown> = {}): NextResponse {
  return NextResponse.json({ error: ERROR_SENTENCES[code], code, ...extra }, { status });
}
