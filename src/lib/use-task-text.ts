"use client";

import { useTranslations } from "next-intl";
import { categoryName } from "@/lib/task-categories";

// The shared Zod schema carries English sentences; these are the ones a task form or a CSV row can show.
export const TASK_VALIDATION: Record<string, string> = {
  "Title must be at least 5 characters": "title",
  "Details must be at least 20 characters": "details",
  "At least 1 worker required": "workers",
  "Payout must be a whole number of coins": "wholeCoins",
  "Minimum payout is 1 coin": "minPayout",
  "Completion date is required": "date",
  "Submission instructions required": "instructions",
  "Enter the number of workers": "workersNumber",
  "The number of workers must be a whole number": "wholeWorkers",
  "Enter the payout in coins": "payoutNumber",
  "Write the deadline as year-month-day: YYYY-MM-DD": "dateFormat",
  "The deadline must be in the future": "datePassed",
  "The deadline can be at most one year away": "dateFar",
  "The level must be 0, 1, 2 or 3": "level",
  "Write mobile, desktop or both (mobile|desktop) as the devices": "devices",
  "The minimum time must be 0 to 3600 seconds": "seconds",
  "Invalid URL": "link",
};

export function useTaskText() {
  const t = useTranslations("taskForm");
  return {
    validation: (message?: string) => (message && TASK_VALIDATION[message] ? t(`validation.${TASK_VALIDATION[message]}`) : message),
    category: (name: string) => categoryName(t, name),
  };
}
