import { z } from "zod";
import { httpUrl } from "./http-url";

export const submissionSchema = z
  .object({
    details: z.string().min(10, "Please provide submission details").max(10_000),
    proofLinks: z.array(httpUrl("Invalid URL")).max(10),
    proofImageUrl: httpUrl().optional().or(z.literal("")),
  })
  // Many tasks ask for a screenshot and nothing else, so a picture alone is enough.
  .refine((s) => s.proofLinks.length > 0 || Boolean(s.proofImageUrl), { path: ["proofLinks"], message: "Add a picture or a link as proof" });

/** A buyer who rejects work has to say why: the worker reads it, and an admin does after an appeal. */
export const REJECT_REASON_MIN = 10;
export const REJECT_REASON_MAX = 500;

/** The reason as it is stored, or null when it is too short. */
export function rejectReason(value: unknown): string | null {
  const text = typeof value === "string" ? value.trim().slice(0, REJECT_REASON_MAX) : "";
  return text.length >= REJECT_REASON_MIN ? text : null;
}

export type SubmissionFormData = z.infer<typeof submissionSchema>;
