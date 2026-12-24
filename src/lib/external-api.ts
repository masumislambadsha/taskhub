import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { authenticateApiKey, type ApiContext } from "@/lib/api-keys";
import type { ApiScope } from "@/lib/developer-options";
import { problem } from "@/lib/problem";
import { withRequestLogging } from "@/lib/with-request-logging";

type Handler<P> = (req: NextRequest, ctx: ApiContext, params: P) => Promise<Response>;

/** Shared helpers such as `withIdempotency` answer in the website's error format; this API promises problem details for every error. */
async function asProblem(res: Response): Promise<Response> {
  if (res.status < 400 || !res.headers.get("content-type")?.startsWith("application/json")) return res;
  const body = (await res.clone().json().catch(() => null)) as { error?: unknown; code?: unknown } | null;
  return typeof body?.code === "string" ? problem(res.status, body.code.toLowerCase(), String(body.error ?? body.code)) : res;
}

/** Wraps an API-key route: authenticates and checks the scope first, then runs the handler with the caller. */
export function apiRoute<P = Record<string, never>>(name: string, scope: ApiScope, handler: Handler<P>) {
  return withRequestLogging(name, async function route(req: NextRequest, context: { params: Promise<P> }) {
    await connectDB();
    const auth = await authenticateApiKey(req, scope);
    if (!auth.ok) return auth.response;
    return asProblem(await handler(req, auth.ctx, context?.params ? await context.params : ({} as P)));
  });
}

export const isId = (id: string) => mongoose.isValidObjectId(id);

/** `?limit=` (1 to 100, default 20) and `?cursor=` (the `_id` to continue after). */
export function pageParams(req: NextRequest): { limit: number; cursor: string | null } {
  const sp = new URL(req.url).searchParams;
  const limit = Math.min(100, Math.max(1, Number.parseInt(sp.get("limit") ?? "20", 10) || 20));
  const cursor = sp.get("cursor");
  return { limit, cursor: cursor && isId(cursor) ? cursor : null };
}

/** Cursor pagination over `_id`, newest first: fetch one extra row to know whether there is a next page. */
export function pageOf<T extends { _id: unknown }>(rows: T[], limit: number): { data: T[]; nextCursor: string | null } {
  const data = rows.slice(0, limit);
  return { data, nextCursor: rows.length > limit ? String(data[data.length - 1]._id) : null };
}

export const json = (body: unknown, status = 200) => NextResponse.json(body, { status });

export function taskView(t: Record<string, unknown>) {
  return {
    id: String(t._id),
    title: t.title,
    details: t.details,
    category: t.category ?? null,
    status: t.status,
    requiredWorkers: t.requiredWorkers,
    filledWorkers: t.filledWorkers,
    payableAmount: t.payableAmount,
    completionDate: t.completionDate,
    submissionInfo: t.submissionInfo,
    minLevel: t.minLevel ?? 0,
    minSeconds: t.minSeconds ?? 0,
    createdAt: t.createdAt,
  };
}

export function submissionView(s: Record<string, unknown>) {
  return {
    id: String(s._id),
    taskId: String(s.taskId),
    taskTitle: s.taskTitle,
    workerId: String(s.workerId),
    workerName: s.workerName,
    status: s.status,
    payableAmount: s.payableAmount,
    details: s.details,
    proofLinks: s.proofLinks ?? [],
    proofImageUrl: s.proofImageUrl ?? null,
    rejectionReason: s.rejectionReason ?? null,
    autoApproveAt: s.autoApproveAt ?? null,
    createdAt: s.createdAt,
    decidedAt: s.decidedAt ?? null,
  };
}
