import { z } from "zod";
import { httpUrl } from "./http-url";

export const submissionSchema = z.object({
  details: z.string().min(10, "Please provide submission details").max(10_000),
  proofLinks: z.array(httpUrl("Invalid URL")).min(1, "At least one proof link is required").max(10),
  proofImageUrl: httpUrl().optional().or(z.literal("")),
});

export type SubmissionFormData = z.infer<typeof submissionSchema>;
