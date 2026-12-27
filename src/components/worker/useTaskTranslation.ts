"use client";

import { useState } from "react";
import axios from "axios";
import toast from "react-hot-toast";
import { useLocale, useTranslations } from "next-intl";
import { useApiError } from "@/lib/use-api-error";
import type { TaskText } from "@/lib/ai/translate";

/** The reader's language already, judged by the script: Bangla letters or not. */
export function writtenIn(text: string): "bn" | "en" {
  const letters = text.match(/\p{L}/gu) ?? [];
  const bangla = letters.filter((c) => c >= "\u0980" && c <= "\u09ff").length;
  return bangla * 2 > letters.length ? "bn" : "en";
}

/** "Translate" and "Show the original" for the text of one task. The translation is fetched once. */
export function useTaskTranslation(taskId: string) {
  const t = useTranslations("translate");
  const locale = useLocale();
  const errorText = useApiError();
  const [got, setGot] = useState<{ to: string; text: TaskText } | null>(null);
  const [on, setOn] = useState(false);
  const [busy, setBusy] = useState(false);
  const shown = on && got?.to === locale ? got.text : null;

  async function toggle() {
    if (shown) return setOn(false);
    if (got?.to === locale) return setOn(true);
    setBusy(true);
    try {
      const { data } = await axios.post<TaskText>(`/api/v1/tasks/${taskId}/translate`, { to: locale });
      setGot({ to: locale, text: data });
      setOn(true);
    } catch (err) {
      // The shared AI sentences speak of the AI writer, so these two have their own here.
      const code = axios.isAxiosError(err) ? (err.response?.data as { code?: string } | undefined)?.code : undefined;
      toast.error(code === "AI_UNAVAILABLE" || code === "AI_FAILED" || !axios.isAxiosError(err) ? t("failed") : errorText(err));
    } finally {
      setBusy(false);
    }
  }

  return {
    t,
    shown,
    busy,
    toggle,
    /** Offered only when the task is written in the other language. */
    offered: (task: TaskText) => writtenIn(`${task.title} ${task.details} ${task.submissionInfo}`) !== locale,
  };
}
