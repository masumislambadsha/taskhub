import { Types } from "mongoose";
import { apiRoute, isId, json, taskView } from "@/lib/external-api";
import { problem } from "@/lib/problem";
import Task from "@/models/Task";

/** One of your tasks. Scope `tasks:read`. Someone else's task answers 404, not 403, so IDs cannot be probed. */
export const GET = apiRoute<{ id: string }>("/api/v1/external/tasks/[id]", "tasks:read", async (_req, ctx, { id }) => {
  if (!isId(id)) return problem(404, "not_found", "Not found");
  const task = await Task.findOne({ _id: id, buyerId: new Types.ObjectId(ctx.userId) }).lean();
  if (!task) return problem(404, "not_found", "Not found");
  return json(taskView(task as never));
});
