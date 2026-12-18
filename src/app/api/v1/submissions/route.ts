import { deviceFromUserAgent } from "@/lib/device-type";
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import Submission from "@/models/Submission";
import FraudFlag from "@/models/FraudFlag";
import Task from "@/models/Task";
import { ensureTrustLevel } from "@/lib/trust-data";
import { requireApprovedWorker } from "@/lib/worker-verification";
import { requireVerifiedEmail } from "@/lib/email-verification";
import { levelName } from "@/lib/trust";
import { evaluateLinks, recordSighting } from "@/lib/fraud/signals";
import { isAllowedProofImageUrl } from "@/lib/fraud/duplicate-proof";
import { submitWork } from "@/lib/ledger/flows/submissions";
import { submissionSchema } from "@/lib/validators/submission";
import { drainOutboxQuietly } from "@/lib/outbox";
import { redactEmailFields } from "@/lib/privacy";
import { withRequestLogging } from "@/lib/with-request-logging";
import { withIdempotency } from "@/lib/idempotency";
import { emitWebhookEvent } from "@/lib/webhooks";
import { submissionEventData } from "@/lib/submission-actions";
import { scheduleAiProofCheck, scheduleAutoApprove, scheduleProofHash } from "@/lib/queue/auto-approve-queue";
import { consume, rateLimitedResponse } from "@/lib/ratelimit";
import { apiError } from "@/lib/api-errors";
import { isAdminRole } from "@/lib/roles";
import { mfaProblem, mfaResponse } from "@/lib/admin-guard";

export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session)
    return apiError("UNAUTHORIZED", 401);

  // A worker and a buyer see their own; any other role (an admin) sees every submission, so it needs the same
  // two-factor check as the admin routes, or a password alone would read them all.
  if (session.user.role !== "worker" && session.user.role !== "buyer") {
    if (!isAdminRole(session.user.role)) return apiError("FORBIDDEN", 403);
    const problem = await mfaProblem(session);
    if (problem) return mfaResponse(problem);
  }

  await connectDB();
  const { searchParams } = new URL(req.url);
  // Numbers that are not numbers fall back to the defaults, and a page is at most 100 submissions.
  const page = Math.max(1, parseInt(searchParams.get("page") ?? "1") || 1);
  const limit = Math.min(100, Math.max(1, parseInt(searchParams.get("limit") ?? "10") || 10));
  const status = searchParams.get("status");

  const query: Record<string, unknown> = {};
  if (session.user.role === "worker") query.workerId = session.user.id;
  if (session.user.role === "buyer") query.taskBuyerId = session.user.id;
  if (status && status !== "all") query.status = status;

  const [submissions, total] = await Promise.all([
    Submission.find(query)
      // Pending work is a to-do list: the one closest to auto-approving comes first.
      .sort(status === "pending" ? "autoApproveAt createdAt" : "-createdAt")
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    Submission.countDocuments(query),
  ]);

  // Buyers see a "Possible duplicate proof" badge. Workers never see fraud flags.
  let flagged = new Set<string>();
  if (session.user.role === "buyer" && submissions.length) {
    const flags = await FraudFlag.find({
      submissionId: { $in: submissions.map((s) => s._id) },
      type: "duplicate_proof",
      status: { $in: ["open", "confirmed"] },
    })
      .select("submissionId")
      .lean();
    flagged = new Set(flags.map((f) => String(f.submissionId)));
  }

  return NextResponse.json({
    submissions: redactEmailFields(
      submissions.map((s) => {
        const { aiCheck, ...rest } = s as typeof s & { aiCheck?: { badge: string | null; problems: string[]; usernameCheck?: string; detectedUsername?: string | null; statedUsername?: string | null } };
        if (session.user.role !== "buyer") return rest; // workers never see the AI check
        return { ...rest, possibleDuplicateProof: flagged.has(String(s._id)), aiBadge: aiCheck?.badge ?? null, aiProblems: aiCheck?.badge === "problem" ? aiCheck.problems : [], aiUsernameMismatch: aiCheck?.usernameCheck === "mismatch" ? { visible: aiCheck.detectedUsername ?? "", stated: aiCheck.statedUsername ?? "" } : null };
      }),
      ["workerEmail"],
      session.user,
      "workerId",
    ),
    total,
    page,
    pages: Math.ceil(total / limit),
  });
}

export const POST = withRequestLogging("/api/v1/submissions", async function POST(req: NextRequest) {
  const session = await auth();
  if (!session || session.user.role !== "worker") {
    return apiError("UNAUTHORIZED", 401);
  }

  // Only approved workers may earn (roadmap 3.7). Checked on the server, in the database, not from the session.
  await connectDB();
  const notApproved = await requireApprovedWorker(session.user.id);
  if (notApproved) return notApproved;
  const unverified = await requireVerifiedEmail(session.user.id);
  if (unverified) return unverified;

  await recordSighting(session.user.id, req.headers, "submit");
  await evaluateLinks(session.user.id);

  return withIdempotency(req, session.user.id, async () => {
    // Counted here, so a replayed request does not use up the hour's 30.
    const limit = await consume("submit", session.user.id);
    if (!limit.ok) return rateLimitedResponse(limit.retryAfterSeconds);

    const body = await req.json();
    const parsed = submissionSchema.safeParse(body);
    if (!parsed.success)
      return NextResponse.json(
        { error: parsed.error.flatten() },
        { status: 400 },
      );

    // The duplicate-screenshot check and the AI proof check can only read images on the upload host. A screenshot
    // anywhere else would skip both, so it is not accepted (uploads from the app always land on that host).
    if (parsed.data.proofImageUrl && !isAllowedProofImageUrl(parsed.data.proofImageUrl)) {
      return apiError("VALIDATION_FAILED", 400, { error: "Upload the screenshot through TaskHub." });
    }

    await connectDB();

    // The level decides the daily cap and the task gate; refresh it if it is old.
    const workerLevel = await ensureTrustLevel(session.user.id);

    // Level gate, checked on the server: some tasks only open to trusted workers.
    if (typeof body.taskId === "string" && /^[0-9a-fA-F]{24}$/.test(body.taskId)) {
      const gate = await Task.findById(body.taskId).select("minLevel devices").lean();
      if (gate?.devices?.length) {
        const device = deviceFromUserAgent(req.headers.get("user-agent"));
        if (!gate.devices.includes(device)) {
          return apiError("DEVICE_NOT_ALLOWED", 403, { allowed: gate.devices });
        }
      }
      if (gate?.minLevel) {
        if (workerLevel < gate.minLevel) {
          return apiError("LEVEL_TOO_LOW", 403, {
            error: `This task needs level ${levelName(gate.minLevel)} or higher. Your level is ${levelName(workerLevel)}.`,
          });
        }
      }
    }

    const result = await submitWork({
      taskId: body.taskId,
      worker: {
        id: session.user.id,
        name: session.user.name ?? "",
        email: session.user.email ?? "",
      },
      data: parsed.data,
    });
    if (!result.ok && result.reason === "daily_cap") {
      return apiError("DAILY_CAP", 403, { cap: result.cap, used: result.used, resetsAt: result.resetsAt });
    }
    if (!result.ok && result.reason === "too_fast") {
      return apiError("TOO_FAST", 400, {
        error: `Spend a little more time on this task first. You can submit in ${result.waitSeconds} seconds.`,
        waitSeconds: result.waitSeconds,
        params: { seconds: result.waitSeconds },
      });
    }
    if (!result.ok) {
      const code = {
        not_available: "TASK_NOT_AVAILABLE",
        pending_exists: "SUBMISSION_PENDING",
        full: "TASK_FULL",
      }[result.reason] as "TASK_NOT_AVAILABLE" | "SUBMISSION_PENDING" | "TASK_FULL";
      return apiError(code, 400);
    }
    const { submission, task } = result;

    // After the commit. If Redis is down the 15-minute sweep approves on time.
    if (submission.autoApproveAt) {
      await scheduleAutoApprove(String(submission._id), submission.autoApproveAt);
    }

    // Fingerprint the screenshot in the worker; the sweep covers a lost job.
    if (submission.proofImageUrl) {
      await scheduleProofHash(String(submission._id));
      await scheduleAiProofCheck(String(submission._id));
    }

    await emitWebhookEvent(String(submission.taskBuyerId), "submission.created", submissionEventData(submission), `${submission._id}:created`);

    // The buyer's notice was queued with the submission; send it now.
    await drainOutboxQuietly();

    return NextResponse.json(submission, { status: 201 });
  });
});
