"use client";

import { useState } from "react";
import axios from "axios";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { useApiError } from "@/lib/use-api-error";
import { useTaskText } from "@/lib/use-task-text";
import { formatNumber } from "@/lib/format";
import type { Locale } from "@/i18n/config";

interface Hit {
  _id: string;
  title: string;
  category?: string;
  payableAmount: number;
}
interface Answer {
  q: string;
  mode: "semantic" | "keywords";
  results: Hit[];
}

/**
 * "Smart search" in the worker task list: describe what you want to do in your own words. With an embeddings model
 * it finds tasks by meaning; without one (the default local setup) it is a plain keyword search and says so.
 */
export default function SmartSearch() {
  const t = useTranslations("workerTasks.smart");
  const locale = useLocale() as Locale;
  const taskText = useTaskText();
  const errorText = useApiError();
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [answer, setAnswer] = useState<Answer | null>(null);

  async function run(e: React.FormEvent) {
    e.preventDefault();
    const text = q.trim();
    if (text.length < 2) {
      setError(t("tooShort"));
      return;
    }
    setBusy(true);
    setError("");
    try {
      const res = await axios.get<{ results: Hit[]; mode: "semantic" | "keywords" }>("/api/v1/tasks/search", { params: { q: text } });
      setAnswer({ q: text, mode: res.data.mode, results: res.data.results });
    } catch (err) {
      setAnswer(null);
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="bg-white rounded-xl border border-primary/5 shadow-sm p-4 space-y-3" data-testid="smart-search">
      <form onSubmit={run} className="flex flex-col sm:flex-row gap-3">
        <label className="flex-1 text-sm text-primary">
          <span className="font-semibold">{t("label")}</span>
          <input
            data-testid="smart-search-input"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            maxLength={200}
            placeholder={t("placeholder")}
            className="mt-1 w-full h-10 px-4 rounded-lg border border-primary/15 bg-background text-sm text-primary focus:outline-none"
          />
        </label>
        <button
          type="submit"
          data-testid="smart-search-go"
          disabled={busy}
          className="self-end h-10 px-5 rounded-lg bg-primary text-white text-sm font-semibold disabled:opacity-50"
        >
          {busy ? t("searching") : t("go")}
        </button>
      </form>
      {error ? (
        <p className="text-sm text-red-600" role="alert" data-testid="smart-search-error">
          {error}
        </p>
      ) : null}
      {answer ? (
        <div data-testid="smart-search-results" data-mode={answer.mode} className="space-y-2">
          <p className="text-xs text-primary/70" data-testid="smart-search-mode">
            {answer.mode === "semantic" ? t("modeSemantic") : t("modeKeywords")}
          </p>
          {answer.results.length === 0 ? (
            <p className="text-sm text-primary/70">{t("none", { q: answer.q })}</p>
          ) : (
            <ul className="divide-y divide-primary/5">
              {answer.results.map((r) => (
                <li key={r._id} className="py-2 flex items-center justify-between gap-3 text-sm">
                  <Link href={`/worker/tasks/${r._id}`} className="font-semibold text-primary hover:underline">
                    {r.title}
                  </Link>
                  <span className="text-xs text-primary/70 whitespace-nowrap">
                    {r.category ? `${taskText.category(r.category)} · ` : ""}
                    {t("coins", { n: formatNumber(r.payableAmount, locale) })}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}
    </section>
  );
}
