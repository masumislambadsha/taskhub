"use client";

import { useTranslations } from "next-intl";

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

// Categories are stored in English (they are filter values); only their display is translated.
const CATEGORIES: Record<string, string> = {
  "Social Media": "social",
  "Video & Audio": "video",
  "Writing & Reviews": "writing",
  "App Testing": "app",
  Research: "research",
  "Data Entry": "data",
  Other: "other",
};

export function useTaskText() {
  const t = useTranslations("taskForm");
  return {
    validation: (message?: string) => (message && VALIDATION[message] ? t(`validation.${VALIDATION[message]}`) : message),
    category: (name: string) => (CATEGORIES[name] ? t(`categories.${CATEGORIES[name]}`) : name),
  };
}
