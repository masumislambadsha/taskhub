import { Types } from "mongoose";
import { apiRoute, json, pageOf, pageParams, taskView } from "@/lib/external-api";
import { withIdempotency } from "@/lib/idempotency";
import { createFundedTask } from "@/lib/ledger/flows/tasks";
import { problem } from "@/lib/problem";
import { scheduleAiTaskPolicy, scheduleEmbedTask } from "@/lib/queue/auto-approve-queue";
import { taskSchema } from "@/lib/validators/task";
import Task from "@/models/Task";
import User from "@/models/User";

/** Your tasks, newest first, with cursor pagination. Scope `tasks:read`. */
export const GET = apiRoute("/api/v1/external/tasks", "tasks:read", async (req, ctx) => {
  const { limit, cursor } = pageParams(req);
  const status = new URL(req.url).searchParams.get("status");
  const filter: Record<string, unknown> = { buyerId: new Types.ObjectId(ctx.userId) };
  if (status && ["open", "closed", "blocked", "archived"].includes(status)) filter.status = status;
  if (cursor) filter._id = { $lt: new Types.ObjectId(cursor) };
  const rows = await Task.find(filter).sort({ _id: -1 }).limit(limit + 1).lean();
  const page = pageOf(rows, limit);
  return json({ data: page.data.map((t) => taskView(t as never)), nextCursor: page.nextCursor });
});

/** Posts a task and funds it from your coins (held in escrow), exactly like the website. Scope `tasks:write`. Send an `Idempotency-Key`. */
export const POST = apiRoute("/api/v1/external/tasks", "tasks:write", async (req, ctx) =>
  withIdempotency(req, ctx.userId, async () => {
    const body = await req.json().catch(() => null);
    const parsed = taskSchema.safeParse(body);
    if (!parsed.success) {
      return problem(422, "validation_failed", "The task is not valid", "Fix the listed fields and send it again.", { errors: parsed.error.flatten().fieldErrors });
    }
    const buyer = await User.findById(ctx.userId).select("name email").lean();
    const created = await createFundedTask({ buyerId: ctx.userId, buyerName: buyer?.name ?? "Buyer", buyerEmail: buyer?.email ?? "", data: parsed.data });
    if (!created.ok) return problem(402, "insufficient_coins", "Not enough coins", "Buy coins, or post a smaller task. The reward for every worker slot is held when a task is posted.");
    await scheduleEmbedTask(String(created.task._id));
    // The same AI policy check the website route queues (it runs in the worker; the caller never sees its result).
    await scheduleAiTaskPolicy(String(created.task._id));
    return json(taskView(created.task.toObject() as never), 201);
  }),
);
