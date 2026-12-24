import { z } from "zod";
import type { TASK_CATEGORIES } from "@/lib/constants";

/** The fields a template may carry. Money-moving fields are suggestions the buyer reviews. */
export const templateDataSchema = z.object({
  title: z.string().min(5).max(200),
  details: z.string().min(20).max(5000),
  category: z.string().max(60).optional(),
  submissionInfo: z.string().min(10).max(2000),
  payableAmount: z.number().int().min(1).optional(),
  requiredWorkers: z.number().int().min(1).optional(),
  minLevel: z.number().int().min(0).max(3).optional(),
  devices: z.array(z.enum(["mobile", "desktop"])).max(2).optional(),
});
export type TemplateData = z.infer<typeof templateDataSchema>;

export const saveTemplateSchema = z.object({ name: z.string().trim().min(2).max(80), data: templateDataSchema });

export interface PlatformTemplate {
  id: string;
  name: string;
  /** The category must be one of the list the buyer and the worker choose from, or the filter never finds the task. */
  data: TemplateData & { category: (typeof TASK_CATEGORIES)[number] };
}

/** Ready-made templates for legitimate work only. Each asks for something a worker can really do and show. Their Bangla texts are the messages `newTask.templates.*`. */
export const PLATFORM_TEMPLATES: PlatformTemplate[] = [
  {
    id: "platform:app-testing",
    name: "App testing feedback",
    data: {
      title: "Try our app and report what is confusing",
      details: "Install the app, create an account and finish the main flow once. Tell us where you got stuck, what was unclear and one thing you would change. Use your own honest opinion; do not create more than one account.",
      category: "App Testing",
      submissionInfo: "Send 3 to 5 sentences of feedback and one screenshot of the screen where you got stuck.",
      payableAmount: 15,
      requiredWorkers: 20,
      devices: ["mobile"],
    },
  },
  {
    id: "platform:survey",
    name: "Short survey",
    data: {
      title: "Answer a 10-question survey about your shopping habits",
      details: "Open the survey link and answer every question honestly. It takes about 5 minutes. There are no right or wrong answers.",
      category: "Research",
      submissionInfo: "Paste the completion code shown on the last page of the survey.",
      payableAmount: 8,
      requiredWorkers: 100,
    },
  },
  {
    id: "platform:data-labelling",
    name: "Data labelling",
    data: {
      title: "Label 30 photos as 'with person' or 'without person'",
      details: "Open the sheet we share and write 'with' or 'without' next to each photo link. If you are unsure, write 'unsure' instead of guessing.",
      category: "Data Entry",
      submissionInfo: "Share the link to your finished sheet (set to 'anyone with the link can view').",
      payableAmount: 20,
      requiredWorkers: 10,
      devices: ["desktop"],
    },
  },
  {
    id: "platform:usability-test",
    name: "Website usability test",
    data: {
      title: "Find a product on our website and tell us how it went",
      details: "Visit the website and try to find the item we describe, as you would in real life. Note how long it took and anything that slowed you down.",
      category: "App Testing",
      submissionInfo: "Write how long it took (in minutes), the steps you took, and one screenshot of the product page you ended on.",
      payableAmount: 12,
      requiredWorkers: 15,
    },
  },
];
