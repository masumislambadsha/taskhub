import { Types } from "mongoose";
import { apiRoute, isId, json, submissionView } from "@/lib/external-api";
import { problem } from "@/lib/problem";
import Submission from "@/models/Submission";

/** One submission on your tasks. Scope `submissions:read`. */
export const GET = apiRoute<{ id: string }>("/api/v1/external/submissions/[id]", "submissions:read", async (_req, ctx, { id }) => {
  if (!isId(id)) return problem(404, "not_found", "Not found");
  const s = await Submission.findOne({ _id: id, taskBuyerId: new Types.ObjectId(ctx.userId) }).lean();
  if (!s) return problem(404, "not_found", "Not found");
  return json(submissionView(s as never));
});
