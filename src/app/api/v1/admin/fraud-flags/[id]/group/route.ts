import { withAuthGuard } from "@/lib/auth-unavailable";
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { requireAdmin } from "@/lib/admin-guard";
import { connectDB } from "@/lib/db";
import { auditContextFrom } from "@/lib/audit";
import { groupProblem } from "@/lib/fraud/group-problem";
import { answerGroup, linkedGroup } from "@/lib/fraud/linked-group";
import { drainOutboxQuietly } from "@/lib/outbox";
import { maskEmailFields } from "@/lib/privacy";
import { groupAnswerSchema } from "@/lib/validators/fraud-group";
import { apiError } from "@/lib/api-errors";

type Params = { params: Promise<{ id: string }> };

/** The accounts that an account-level fraud flag links, and what links them (roadmap 3.2). */
async function handleGET(_req: NextRequest, { params }: Params) {
  const guard = await requireAdmin(await auth(), "read");
  if (!guard.ok) return guard.response;
  await connectDB();
  const res = await linkedGroup((await params).id);
  if (!res.ok) return groupProblem(res.reason);
  const { state, accounts, devices, work, flags } = res;
  return NextResponse.json({ state, accounts: maskEmailFields(accounts, ["email"], guard.viewer), devices, work, flags });
}

/** The two mild answers to a group: dismiss its flags, or warn the accounts. Suspending is `../ban-group`. */
async function handlePOST(req: NextRequest, { params }: Params) {
  const guard = await requireAdmin(await auth(), "write");
  if (!guard.ok) return guard.response;
  const body = groupAnswerSchema.safeParse(await req.json().catch(() => null));
  if (!body.success) return apiError("VALIDATION_FAILED", 400);
  await connectDB();
  const res = await answerGroup({ flagId: (await params).id, ...body.data, actorId: guard.userId, audit: auditContextFrom(req, guard) });
  if (!res.ok) return groupProblem(res.reason);
  await drainOutboxQuietly();
  return NextResponse.json(res);
}

export const GET = withAuthGuard(handleGET);
export const POST = withAuthGuard(handlePOST);
