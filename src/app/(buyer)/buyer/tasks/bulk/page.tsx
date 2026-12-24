"use client";

import ScrollArea from "@/components/ui/ScrollArea";
import { useRef, useState } from "react";
import Link from "next/link";
import axios from "axios";
import toast from "react-hot-toast";
import { useRouter } from "next/navigation";
import { MdArrowBack } from "react-icons/md";
import { useLocale, useTranslations } from "next-intl";
import { useApiError } from "@/lib/use-api-error";
import { useTaskText } from "@/lib/use-task-text";
import { formatNumber } from "@/lib/format";
import type { Locale } from "@/i18n/config";
import type { BulkPreview, FileProblem } from "@/lib/bulk-tasks";

type Preview = BulkPreview & { maxRows: number };

/** Post many tasks from a CSV: choose a file, check the preview, confirm. All of them are posted, or none. */
export default function BulkTasksPage() {
  const t = useTranslations("bulkTasks");
  const tx = useTaskText();
  const locale = useLocale() as Locale;
  const n = (v: number) => formatNumber(v, locale);
  const errorText = useApiError();
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [csv, setCsv] = useState("");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [busy, setBusy] = useState(false);
  // One value per page visit, so pressing Confirm twice posts once.
  const [batchId] = useState(() => crypto.randomUUID());

  async function onFile(file: File | undefined) {
    if (!file) return;
    const text = await file.text();
    setCsv(text);
    setPreview(null);
    setBusy(true);
    try {
      const { data } = await axios.post("/api/v1/tasks/bulk", { csv: text, mode: "preview" });
      setPreview(data);
    } catch (err) {
      toast.error(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  async function confirm() {
    setBusy(true);
    try {
      const { data } = await axios.post("/api/v1/tasks/bulk", { csv, mode: "confirm", batchId });
      toast.success(t("posted", { created: n(data.created), cost: n(data.totalCost) }));
      router.push("/buyer/tasks");
    } catch (err) {
      if (axios.isAxiosError(err) && err.response?.data?.preview) setPreview({ ...err.response.data.preview, maxRows: preview?.maxRows ?? 500 });
      toast.error(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  const bad = preview?.rows.filter((r) => !r.ok) ?? [];

  // Column names are English in the file, in every language.
  const fileProblem = (p: FileProblem) =>
    t.rich(`fileProblems.${p.code}`, {
      columns: "columns" in p ? p.columns.join(", ") : "",
      rows: "rows" in p ? n(p.rows) : "",
      max: n(preview?.maxRows ?? 0),
      c: (chunks) => <span lang="en">{chunks}</span>,
    });
  /** The server writes "column: sentence". */
  const rowProblem = (error: string) => {
    const at = error.indexOf(": ");
    return (
      <>
        <span lang="en">{error.slice(0, at)}</span>: {tx.validation(error.slice(at + 2))}
      </>
    );
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex items-center gap-3">
        <Link href="/buyer/tasks" className="p-2 pl-0 rounded-lg hover:bg-primary/5 text-primary" aria-label={t("back")}>
          <MdArrowBack className="text-sm" />
        </Link>
        <div>
          <h1 className="font-headline text-2xl font-bold text-primary">{t("title")}</h1>
          <p className="text-primary/70 text-sm">{t("subtitle")}</p>
        </div>
      </div>

      <div className="rounded-xl border border-primary/10 bg-white p-5 space-y-3">
        <a href="/api/v1/tasks/bulk" download="taskhub-bulk-template.csv" className="text-sm font-semibold text-secondary hover:underline">{t("template")}</a>
        <input ref={fileRef} aria-label={t("file")} type="file" accept=".csv,text/csv" onChange={(e) => onFile(e.target.files?.[0])} className="block text-sm" />
      </div>

      {preview && (
        <div className="rounded-xl border border-primary/10 bg-white p-5 space-y-4">
          {preview.fileProblems.length > 0 && (
            <ul className="text-sm text-red-700 bg-red-50 rounded-lg p-3 list-disc pl-6">
              {preview.fileProblems.map((p) => <li key={p.code}>{fileProblem(p)}</li>)}
            </ul>
          )}
          {preview.rows.length > 0 && (
            <>
              <p className="text-sm text-primary">
                {t.rich("summary", { rows: n(preview.rows.length), bad: n(bad.length), cost: n(preview.totalCost), b: (c) => <strong>{c}</strong> })}
              </p>
              <ScrollArea label={t("title")} className="max-h-96 overflow-y-auto border border-primary/10 rounded-lg">
                <table className="w-full text-sm">
                  <thead className="bg-primary/5 text-left sticky top-0">
                    <tr><th className="p-2">{t("line")}</th><th className="p-2">{t("rowTitle")}</th><th className="p-2">{t("reward")}</th><th className="p-2">{t("problems")}</th></tr>
                  </thead>
                  <tbody>
                    {preview.rows.map((r) => (
                      <tr key={r.line} className={r.ok ? "" : "bg-red-50"}>
                        <td className="p-2">{n(r.line)}</td>
                        <td className="p-2">{r.task?.title ?? "—"}</td>
                        <td className="p-2">{r.task ? `${n(r.task.payableAmount)} × ${n(r.task.requiredWorkers)}` : "—"}</td>
                        <td className="p-2 text-red-700">{r.errors.map((e) => <div key={e}>{rowProblem(e)}</div>)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </ScrollArea>
            </>
          )}
          <button
            type="button"
            disabled={busy || !preview.valid}
            onClick={confirm}
            className="bg-primary text-white px-5 py-2.5 rounded-lg text-sm font-semibold disabled:opacity-50"
          >
            {busy ? t("working") : preview.valid ? t("post", { count: n(preview.rows.length), cost: n(preview.totalCost) }) : t("fix")}
          </button>
        </div>
      )}
    </div>
  );
}
