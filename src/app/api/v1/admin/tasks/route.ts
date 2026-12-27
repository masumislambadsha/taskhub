import { withAuthGuard } from "@/lib/auth-unavailable";
import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { requireAdmin } from "@/lib/admin-guard";
import { connectDB } from "@/lib/db";
import Task from "@/models/Task";
import { maskEmailFields } from "@/lib/privacy";
import { auditContextFrom } from "@/lib/audit";
import { setTaskStatusAsAdmin } from "@/lib/ledger/flows/tasks";
import { apiError } from "@/lib/api-errors";
import { drainOutboxQuietly } from "@/lib/outbox";

async function handleGET(req: NextRequest) {
  const session = await auth();
  const guard = await requireAdmin(session, "read");
  if (!guard.ok) return guard.response;

  await connectDB();
  const { searchParams } = new URL(req.url);
  const page = parseInt(searchParams.get("page") ?? "1");
  const limit = 15;
  const status = searchParams.get("status");

  const query: Record<string, unknown> = {};
  if (status) query.status = status;

  const [tasks, total] = await Promise.all([
    Task.find(query)
      .sort("-createdAt")
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    Task.countDocuments(query),
  ]);

  return NextResponse.json({
    tasks: maskEmailFields(tasks, ["buyerEmail"], guard.viewer),
    total,
    page,
    pages: Math.ceil(total / limit),
  });
}

const bodySchema = z.object({
  id: z.string().refine((v) => mongoose.isValidObjectId(v)),
  status: z.enum(["open", "blocked", "archived"]),
  reason: z.string().trim().max(500).optional(),
});

async function handlePATCH(req: NextRequest) {
  const session = await auth();
  const guard = await requireAdmin(session, "write");
  if (!guard.ok) return guard.response;

  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return apiError("VALIDATION_FAILED", 400);
  const { id, status, reason } = parsed.data;
  // The buyer is told why their task is gone.
  if (status !== "open" && (reason ?? "").length < 5) return apiError("REASON_REQUIRED", 400);

  await connectDB();
  const result = await setTaskStatusAsAdmin({ taskId: id, status, reason, audit: auditContextFrom(req, guard) });
  if (!result.ok) return result.reason === "finished" ? apiError("TASK_FINISHED", 409) : apiError("NOT_FOUND", 404);
  await drainOutboxQuietly();
  return NextResponse.json(result.task);
}

export const GET = withAuthGuard(handleGET);
export const PATCH = withAuthGuard(handlePATCH);
