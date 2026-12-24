import { Types } from "mongoose";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import type { ApiContext } from "@/lib/api-keys";
import { recordAudit } from "@/lib/audit";
import { submissionView, taskView } from "@/lib/external-api";
import { IDEMPOTENCY_HEADER, withIdempotency } from "@/lib/idempotency";
import { createFundedTask } from "@/lib/ledger/flows/tasks";
import { scheduleAiTaskPolicy, scheduleEmbedTask } from "@/lib/queue/auto-approve-queue";
import { decideSubmission } from "@/lib/submission-actions";
import { REJECT_REASON_MAX, REJECT_REASON_MIN } from "@/lib/validators/submission";
import { taskSchema } from "@/lib/validators/task";
import type { ApiScope } from "@/lib/developer-options";
import Submission from "@/models/Submission";
import Task from "@/models/Task";
import TaskTemplate from "@/models/TaskTemplate";
import User from "@/models/User";

/**
 * What an MCP client can do for a buyer. Each tool names the API-key scope it needs; the server only
 * lists the tools a key may use, and refuses a call to any other. Tools call the same functions as the
 * website and the REST API (escrow, ledger, the submission decision flow), never their own copy.
 */
export interface McpTool {
  name: string;
  scope: ApiScope;
  title: string;
  description: string;
  input: z.ZodRawShape;
  /** Whether the tool changes data (shown to the client as a hint). */
  writes: boolean;
  run(ctx: ApiContext, args: Record<string, unknown>): Promise<ToolOutput>;
}
export type ToolOutput = { data?: unknown; error?: string };

const id = z.string().regex(/^[0-9a-fA-F]{24}$/, "Not a valid ID");
const limit = z.number().int().min(1).max(50).optional();

async function ownedSubmission(ctx: ApiContext, submissionId: string) {
  const sub = await Submission.findById(submissionId).lean();
  if (!sub) return null;
  const task = await Task.findOne({ _id: sub.taskId, buyerId: ctx.userId }).select("_id").lean();
  return task ? sub : null;
}

function aiCheckView(s: { aiCheck?: { verdict: string; confidence: number; badge: string | null; problems: string[]; requirements?: unknown[]; usernameCheck?: string } }) {
  const c = s.aiCheck;
  return c ? { verdict: c.verdict, confidence: c.confidence, badge: c.badge, problems: c.problems, requirements: c.requirements ?? [], usernameCheck: c.usernameCheck ?? "unknown" } : null;
}

export const MCP_TOOLS: McpTool[] = [
  {
    name: "get_balance",
    scope: "tasks:read",
    title: "Get balance",
    description: "Your coin balance.",
    input: {},
    writes: false,
    async run(ctx) {
      const u = await User.findById(ctx.userId).select("coins").lean();
      return { data: { coins: u?.coins ?? 0 } };
    },
  },
  {
    name: "list_my_tasks",
    scope: "tasks:read",
    title: "List my tasks",
    description: "Your tasks, newest first. Optionally only open, closed, blocked or archived ones.",
    input: { status: z.enum(["open", "closed", "blocked", "archived"]).optional(), limit },
    writes: false,
    async run(ctx, a) {
      const filter: Record<string, unknown> = { buyerId: new Types.ObjectId(ctx.userId) };
      if (a.status) filter.status = a.status;
      const rows = await Task.find(filter).sort({ _id: -1 }).limit(Number(a.limit ?? 20)).lean();
      return { data: rows.map((t) => taskView(t as never)) };
    },
  },
  {
    name: "create_task_draft",
    scope: "tasks:read",
    title: "Create a task draft",
    description: "Saves a task as a template named 'Draft: <title>' in your account. Nothing is posted and no coins are spent; open Post New Task on the website, choose the template and publish it there.",
    input: { title: z.string(), details: z.string(), submissionInfo: z.string(), payableAmount: z.number().int().min(1).optional(), requiredWorkers: z.number().int().min(1).optional(), category: z.string().optional() },
    writes: true,
    async run(ctx, a) {
      const parsed = z.object({ title: z.string().min(5).max(200), details: z.string().min(20).max(5000), submissionInfo: z.string().min(10).max(2000), payableAmount: z.number().optional(), requiredWorkers: z.number().optional(), category: z.string().optional() }).safeParse(a);
      if (!parsed.success) return { error: `The draft is not valid: ${parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")}` };
      if ((await TaskTemplate.countDocuments({ ownerId: ctx.userId })) >= 50) return { error: "You already have 50 templates. Delete some on the website first." };
      const t = await TaskTemplate.create({ ownerId: ctx.userId, name: `Draft: ${parsed.data.title}`.slice(0, 80), data: parsed.data });
      return { data: { templateId: String(t._id), name: t.name, next: "Open Post New Task on the website, choose this template and publish it." } };
    },
  },
  {
    name: "create_task",
    scope: "tasks:write",
    title: "Post a task",
    description: "Posts a task and holds the reward for every worker slot (payableAmount x requiredWorkers coins) in escrow, exactly like the website. Fails if the balance is too low. Pass idempotencyKey (8 to 128 letters, digits, _ : . -) to make a retry safe: the same key with the same arguments returns the first result and posts nothing twice.",
    input: { idempotencyKey: z.string().optional(), title: z.string(), details: z.string(), submissionInfo: z.string(), payableAmount: z.number().int(), requiredWorkers: z.number().int(), completionDate: z.string().describe("The last day to send work, YYYY-MM-DD (until midnight in Dhaka)"), category: z.string().optional(), minLevel: z.number().int().min(0).max(3).optional() },
    writes: true,
    async run(ctx, a) {
      const { idempotencyKey, ...rest } = a;
      if (idempotencyKey === undefined) return postTask(ctx, rest);
      return withToolIdempotency(ctx.userId, "create_task", String(idempotencyKey), rest, () => postTask(ctx, rest));
    },
  },
  {
    name: "list_pending_submissions",
    scope: "submissions:read",
    title: "List pending submissions",
    description: "Submissions waiting for your decision, oldest first, each with the AI check result (a hint only). Optionally for one task.",
    input: { taskId: id.optional(), limit },
    writes: false,
    async run(ctx, a) {
      const mine = await Task.find({ buyerId: ctx.userId, ...(a.taskId ? { _id: a.taskId } : {}) }).select("_id").lean();
      const rows = await Submission.find({ taskId: { $in: mine.map((t) => t._id) }, status: "pending" }).sort({ _id: 1 }).limit(Number(a.limit ?? 20)).lean();
      return { data: rows.map((s) => ({ ...submissionView(s as never), aiCheck: aiCheckView(s as never) })) };
    },
  },
  {
    name: "get_submission",
    scope: "submissions:read",
    title: "Get a submission",
    description: "One submission on your tasks, with the AI check result: verdict, confidence, what was checked and any problems. The AI check is a hint; you decide.",
    input: { submissionId: id },
    writes: false,
    async run(ctx, a) {
      const s = await ownedSubmission(ctx, String(a.submissionId));
      if (!s) return { error: "No submission with that ID on your tasks." };
      return { data: { ...submissionView(s as never), aiCheck: aiCheckView(s as never) } };
    },
  },
  {
    name: "approve_submission",
    scope: "submissions:review",
    title: "Approve a submission",
    description: "Approves a pending submission on your task and pays the worker from escrow, once.",
    input: { submissionId: id },
    writes: true,
    async run(ctx, a) {
      const r = await decideSubmission({ submissionId: String(a.submissionId), buyerId: ctx.userId, action: "approve" });
      return r.ok ? { data: submissionView(r.submission.toObject() as never) } : { error: r.status === 404 ? "No pending submission with that ID on your tasks." : r.message };
    },
  },
  {
    name: "reject_submission",
    scope: "submissions:review",
    title: "Reject a submission",
    description: "Rejects a pending submission on your task with a reason the worker will see. The worker can dispute it.",
    input: { submissionId: id, reason: z.string().min(REJECT_REASON_MIN).max(REJECT_REASON_MAX) },
    writes: true,
    async run(ctx, a) {
      const r = await decideSubmission({ submissionId: String(a.submissionId), buyerId: ctx.userId, action: "reject", reason: String(a.reason) });
      return r.ok ? { data: submissionView(r.submission.toObject() as never) } : { error: r.status === 404 ? "No pending submission with that ID on your tasks." : r.message };
    },
  },
];

async function postTask(ctx: ApiContext, a: Record<string, unknown>): Promise<ToolOutput> {
  const parsed = taskSchema.safeParse(a);
  if (!parsed.success) return { error: `The task is not valid: ${parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")}` };
  const buyer = await User.findById(ctx.userId).select("name email").lean();
  const created = await createFundedTask({ buyerId: ctx.userId, buyerName: buyer?.name ?? "Buyer", buyerEmail: buyer?.email ?? "", data: parsed.data });
  if (!created.ok) return { error: "Not enough coins to fund this task." };
  await scheduleEmbedTask(String(created.task._id));
  // The same AI policy check the REST route queues; it runs in the worker and the agent never sees its result.
  await scheduleAiTaskPolicy(String(created.task._id));
  return { data: taskView(created.task.toObject() as never) };
}

/**
 * Makes a tool call safe to retry with the same storage and rules as the REST routes' `Idempotency-Key`
 * (src/lib/idempotency.ts): a first call runs and its result is stored for 24 hours; the same key and
 * arguments again returns that result without running the tool; the same key with other arguments, or while the
 * first call is still running, is refused; a call that returns an error releases the key so it can be retried.
 * The arguments are hashed without the key itself.
 */
export async function withToolIdempotency(userId: string, tool: string, key: string, args: Record<string, unknown>, run: () => Promise<ToolOutput>): Promise<ToolOutput> {
  const req = new NextRequest(`https://mcp.invalid/mcp/tools/${tool}`, { method: "POST", headers: { [IDEMPOTENCY_HEADER]: key }, body: JSON.stringify(args) });
  const res = await withIdempotency(req, userId, async () => {
    const out = await run();
    return out.error ? NextResponse.json({ error: out.error }, { status: 422 }) : NextResponse.json({ data: out.data });
  });
  const body = (await res.json().catch(() => ({}))) as { data?: unknown; error?: string };
  if (res.status >= 200 && res.status < 300) return { data: body.data };
  return { error: body.error ?? "The request could not be completed." };
}

export const toolsFor = (scopes: readonly string[]) => MCP_TOOLS.filter((t) => scopes.includes(t.scope));

/** Runs a tool for a key: refuses a tool outside its scopes, and writes one audit entry for every call, refused or not. */
export async function callTool(ctx: ApiContext, name: string, args: Record<string, unknown>, meta: { ip?: string; userAgent?: string } = {}): Promise<ToolOutput> {
  const tool = MCP_TOOLS.find((t) => t.name === name);
  const actor = { actorId: `api_key:${ctx.prefix}`, actorRole: "api_key", ip: meta.ip, userAgent: meta.userAgent };
  const audit = (outcome: string, extra: Record<string, unknown> = {}) =>
    recordAudit(actor, { action: `mcp.${name}`, targetType: "user", targetId: ctx.userId, after: { outcome, args: summarize(args), ...extra } }).catch(() => undefined);
  if (!tool) {
    await audit("unknown_tool");
    return { error: `Unknown tool: ${name}` };
  }
  if (!ctx.scopes.includes(tool.scope)) {
    await audit("insufficient_scope", { requiredScope: tool.scope });
    return { error: `This key does not have the "${tool.scope}" scope.` };
  }
  try {
    const out = await tool.run(ctx, args);
    await audit(out.error ? "error" : "ok");
    return out;
  } catch (err) {
    await audit("failed");
    throw err;
  }
}

/** Arguments for the log: ids and short values only, never long free text. */
function summarize(args: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(args).map(([k, v]) => [k, typeof v === "string" && v.length > 80 ? `${v.slice(0, 80)}…` : v]));
}
