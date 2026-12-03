import { Types } from "mongoose";
import { apiRoute, json, pageOf, pageParams, submissionView } from "@/lib/external-api";
import Submission from "@/models/Submission";

/** Submissions on your tasks, newest first, with cursor pagination. Filters: `status`, `taskId`. Scope `submissions:read`. */
export const GET = apiRoute("/api/v1/external/submissions", "submissions:read", async (req, ctx) => {
  const { limit, cursor } = pageParams(req);
  const sp = new URL(req.url).searchParams;
  const filter: Record<string, unknown> = { taskBuyerId: new Types.ObjectId(ctx.userId) };
  const status = sp.get("status");
  if (status && ["pending", "approved", "rejected"].includes(status)) filter.status = status;
  const taskId = sp.get("taskId");
  if (taskId && Types.ObjectId.isValid(taskId)) filter.taskId = new Types.ObjectId(taskId);
  if (cursor) filter._id = { $lt: new Types.ObjectId(cursor) };
  const rows = await Submission.find(filter).sort({ _id: -1 }).limit(limit + 1).lean();
  const page = pageOf(rows, limit);
  return json({ data: page.data.map((s) => submissionView(s as never)), nextCursor: page.nextCursor });
});
