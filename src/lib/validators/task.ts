import { z } from "zod";
import { deadlineEnd, lastDeadline } from "@/lib/dhaka-day";
import { httpUrl } from "./http-url";

const LEVEL = "The level must be 0, 1, 2 or 3";
const DEVICES = "Write mobile, desktop or both (mobile|desktop) as the devices";
const SECONDS = "The minimum time must be 0 to 3600 seconds";

export const taskSchema = z.object({
  title: z.string().min(5, "Title must be at least 5 characters"),
  details: z.string().min(20, "Details must be at least 20 characters"),
  category: z.string().optional(),
  minLevel: z.number(LEVEL).int(LEVEL).min(0, LEVEL).max(3, LEVEL).optional(),
  devices: z.array(z.enum(["mobile", "desktop"], DEVICES)).max(2, DEVICES).optional(),
  minSeconds: z.number(SECONDS).int(SECONDS).min(0, SECONDS).max(3600, SECONDS).optional(),
  requiredWorkers: z.number("Enter the number of workers").int("The number of workers must be a whole number").min(1, "At least 1 worker required"),
  payableAmount: z.number("Enter the payout in coins").int("Payout must be a whole number of coins").min(1, "Minimum payout is 1 coin"),
  completionDate: z
    .string("Completion date is required")
    .min(1, { error: "Completion date is required", abort: true })
    .overwrite(deadlineEnd)
    .refine((v) => !Number.isNaN(Date.parse(v)), { error: "Write the deadline as year-month-day: YYYY-MM-DD", abort: true })
    .refine((v) => Date.parse(v) > Date.now(), "The deadline must be in the future")
    .refine((v) => Date.parse(v) <= Date.parse(deadlineEnd(lastDeadline())), "The deadline can be at most one year away")
    .describe("A plain date (YYYY-MM-DD) counts until the end of that day in Dhaka. A full timestamp is taken as it is. At most one year away."),
  submissionInfo: z.string().min(10, "Submission instructions required"),
  imageUrl: httpUrl().optional().or(z.literal("")),
  /** Set when the buyer started from an AI draft (they still reviewed and posted it). */
  draftedWithAI: z.boolean().optional(),
});

export type TaskFormData = z.infer<typeof taskSchema>;
