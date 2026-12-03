"use client";

import { useTranslations } from "next-intl";
import { categoryKey } from "@/lib/task-categories";

// The shared Zod schema carries English sentences; these are the ones the task forms can show.
const VALIDATION: Record<string, string> = {
  "Title must be at least 5 characters": "title",
  "Details must be at least 20 characters": "details",
  "At least 1 worker required": "workers",
  "Payout must be a whole number of coins": "wholeCoins",
  "Minimum payout is 1 coin": "minPayout",
  "Completion date is required": "date",
  "Submission instructions required": "instructions",
};

export function useTaskText() {
  const t = useTranslations("taskForm");
  return {
    validation: (message?: string) => (message && VALIDATION[message] ? t(`validation.${VALIDATION[message]}`) : message),
    category: (name: string) => {
      const key = categoryKey(name);
      return key ? t(`categories.${key}`) : name;
    },
  };
}
