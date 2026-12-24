import { scheduleAiTaskPolicy, scheduleEmbedTask } from "@/lib/queue/auto-approve-queue";
import { createHash } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { cachedJson } from "@/lib/response-cache";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import Task from "@/models/Task";
import User from "@/models/User";
import { deviceFromUserAgent } from "@/lib/device-type";
import { createFundedTask } from "@/lib/ledger/flows/tasks";
import { taskSchema } from "@/lib/validators/task";
import { redactEmailFields } from "@/lib/privacy";
import { withRequestLogging } from "@/lib/with-request-logging";
import { withIdempotency } from "@/lib/idempotency";
import { apiError } from "@/lib/api-errors";
import { startDueJobs } from "@/lib/jobs/after-response";

export async function GET(req: NextRequest) {
  startDueJobs();
  await connectDB();
  const { searchParams } = new URL(req.url);
  // Numbers that are not numbers fall back to the defaults, and a page is at most 100 tasks (found by the OWASP ZAP API scan).
  const page = Math.max(1, parseInt(searchParams.get("page") ?? "1") || 1);
  const limit = Math.min(100, Math.max(1, parseInt(searchParams.get("limit") ?? "12") || 12));
  // A NUL byte is not allowed in a MongoDB regular expression (it answered 500), so control characters are dropped.
  const search = (searchParams.get("search") || "").replace(/[\u0000-\u001f\u007f]/g, "");
  const category = searchParams.get("category") || "";
  const minPayout = parseInt(searchParams.get("minPayout") || "0") || 0;
  // Only known fields may be sorted on: any other text made Mongoose throw (a 500 found by the OWASP ZAP API scan).
  const requestedSort = searchParams.get("sort") ?? "";
  const sort = /^-?(createdAt|payableAmount|completionDate|title|requiredWorkers)$/.test(requestedSort) ? requestedSort : "-createdAt";

  const buyerOnly = searchParams.get("buyerOnly");
  const session = await auth();

  const query: Record<string, unknown> = {};
  if (buyerOnly && session) {
    query.buyerId = session.user.id;
  } else {
    query.status = "open";
  }
  // Targeting: a worker is only shown tasks they could actually submit to (the submission route checks again).
  if (session?.user?.role === "worker" && !buyerOnly) {
    const device = deviceFromUserAgent(req.headers.get("user-agent"));
    const me = await User.findById(session.user.id).select("trust.level").lean();
    query.$and = [
      { $or: [{ devices: { $exists: false } }, { devices: { $size: 0 } }, { devices: device }] },
      { $or: [{ minLevel: { $exists: false } }, { minLevel: { $lte: me?.trust?.level ?? 0 } }] },
    ];
  }
  if (search) query.title = { $regex: search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), $options: "i" }; // literal text, not a pattern
  if (category) query.category = category;
  if (minPayout > 0) query.payableAmount = { $gte: minPayout };

  const fetchPage = async () => {
    const [rows, count] = await Promise.all([
      Task.find(query)
        .sort(sort)
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Task.countDocuments(query),
    ]);
    return { tasks: rows, total: count };
  };

  // The public list is the same for everyone with the same filters and targeting (device and level), and every
  // request counted the matching tasks (a scan for a text search): load testing showed that was most of MongoDB's
  // CPU. Cache the raw page for a few seconds, shared between the web instances through Redis. A new task shows up
  // within TASK_LIST_CACHE_SECONDS (default 15); submitting still checks the task itself. "Mine" is never cached.
  const ttl = buyerOnly ? 0 : Number(process.env.TASK_LIST_CACHE_SECONDS || 15);
  const { tasks, total } = await cachedJson(
    `tasks:${createHash("sha256").update(JSON.stringify({ query, sort, page, limit })).digest("hex").slice(0, 24)}`,
    ttl,
    fetchPage,
  );

  return NextResponse.json({
    tasks: redactEmailFields(tasks, ["buyerEmail"], session?.user, "buyerId"),
    total,
    page,
    pages: Math.ceil(total / limit),
  });
}

export const POST = withRequestLogging("/api/v1/tasks", async function POST(req: NextRequest) {
  const session = await auth();
  if (!session || session.user.role !== "buyer") {
    return apiError("UNAUTHORIZED", 401);
  }

  return withIdempotency(req, session.user.id, async () => {
    const body = await req.json();
    const parsed = taskSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.flatten() },
        { status: 400 },
      );
    }

    await connectDB();
    const created = await createFundedTask({
      buyerId: session.user.id,
      buyerName: session.user.name || "Unknown",
      buyerEmail: session.user.email || "",
      data: parsed.data,
    });
    if (!created.ok) {
      return NextResponse.json({ error: "INSUFFICIENT_COINS" }, { status: 400 });
    }
    const task = created.task;
    // Embed it for semantic search in the worker; the sweep covers a lost job.
    await scheduleEmbedTask(String(task._id));
    // The AI policy check runs in the worker (off unless AI is configured); the buyer never waits for it and never sees its result.
    await scheduleAiTaskPolicy(String(task._id));

    return NextResponse.json(task, { status: 201 });
  });
});
