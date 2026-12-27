import { z } from "zod";

const state = z.string().min(1).max(64).describe("The `state` that came with the group you were shown. When the group is another one by now, nothing happens (409 `GROUP_CHANGED`).");

export const groupBanSchema = z.object({ state });
export const groupAnswerSchema = groupBanSchema.extend({ action: z.enum(["dismiss", "warn"]) });
