import { z } from "zod";
import { httpUrl } from "./http-url";

export const taskSchema = z.object({
  title: z.string().min(5, "Title must be at least 5 characters"),
  details: z.string().min(20, "Details must be at least 20 characters"),
  category: z.string().optional(),
  minLevel: z.number().int().min(0).max(3).optional(),
  devices: z.array(z.enum(["mobile", "desktop"])).max(2).optional(),
  minSeconds: z.number().int().min(0).max(3600).optional(),
  requiredWorkers: z.number().int().min(1, "At least 1 worker required"),
  payableAmount: z.number().int("Payout must be a whole number of coins").min(1, "Minimum payout is 1 coin"),
  completionDate: z.string().min(1, "Completion date is required"),
  submissionInfo: z.string().min(10, "Submission instructions required"),
  imageUrl: httpUrl().optional().or(z.literal("")),
  /** Set when the buyer started from an AI draft (they still reviewed and posted it). */
  draftedWithAI: z.boolean().optional(),
});

export type TaskFormData = z.infer<typeof taskSchema>;
