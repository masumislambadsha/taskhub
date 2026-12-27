"use client";

import { useState } from "react";
import axios from "axios";
import Swal from "sweetalert2";
import toast from "react-hot-toast";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { useApiError } from "@/lib/use-api-error";
import { formatDateTime, formatNumber } from "@/lib/format";
import type { Locale } from "@/i18n/config";
import { useReadOnly } from "@/hooks/useReadOnly";
import ProofHints from "./ProofHints";

interface Row {
  _id: string;
  status: string;
  openedBy?: "worker" | "system";
  createdAt: string;
  ageHours: number;
  overdue: boolean;
  submission: { taskTitle: string; payableAmount: number; workerName: string; taskBuyerName: string } | null;
}

// The server's 48-hour wait before a dispute counts as overdue (ADMIN_SLA_MS) and
// the minimum length of the admin's note (MIN_ADMIN_NOTE_LENGTH).
const OVERDUE_HOURS = 48;
const MIN_NOTE = 10;
const KNOWN_STATUS = ["open", "under_review", "resolved_worker", "resolved_buyer", "withdrawn"];

export default function AdminDisputesPage() {
  const t = useTranslations("adminDisputes");
  const errorText = useApiError();
  const locale = useLocale() as Locale;
  const n = (v: number) => formatNumber(v, locale);
  const pct = (v: number | null) =>
    v === null ? t("notAvailable") : formatNumber(v, locale, { style: "percent", maximumFractionDigits: 0 });
  const flagsLine = (f: { open: number; confirmed: number }) =>
    f.open + f.confirmed > 0 && <p className="text-xs font-semibold text-red-700">{t("flags", f)}</p>;
  const statusText = (s: string) => (KNOWN_STATUS.includes(s) ? t(`status.${s}`) : s.replace("_", " "));
  const [open, setOpen] = useState<string | null>(null);
  const qc = useQueryClient();
  const { readOnly, readOnlyTitle } = useReadOnly();

  const list = useQuery({
    queryKey: ["admin-disputes"],
    queryFn: () => axios.get("/api/v1/admin/disputes").then((r) => r.data),
  });
  const detail = useQuery({
    queryKey: ["admin-dispute", open],
    enabled: Boolean(open),
    queryFn: () => axios.get(`/api/v1/admin/disputes/${open}`).then((r) => r.data),
  });

  const claim = useMutation({
    mutationFn: (id: string) => axios.post(`/api/v1/admin/disputes/${id}/claim`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin-disputes"] });
      qc.invalidateQueries({ queryKey: ["admin-dispute"] });
    },
    onError: (err) => toast.error(errorText(err)),
  });
  const decide = useMutation({
    mutationFn: (v: { id: string; winner: "worker" | "buyer"; note: string }) =>
      axios.post(`/api/v1/admin/disputes/${v.id}/decide`, { winner: v.winner, note: v.note }),
    onSuccess: () => {
      toast.success(t("decided"));
      setOpen(null);
      qc.invalidateQueries({ queryKey: ["admin-disputes"] });
    },
    onError: (err) => toast.error(errorText(err)),
  });

  async function choose(id: string, winner: "worker" | "buyer") {
    const { value, isConfirmed } = await Swal.fire({
      title: winner === "worker" ? t("decideWorkerTitle") : t("decideBuyerTitle"),
      text: winner === "worker" ? t("decideWorkerText") : t("decideBuyerText"),
      input: "textarea",
      inputPlaceholder: t("notePlaceholder", { min: n(MIN_NOTE) }),
      showCancelButton: true,
      confirmButtonText: t("saveDecision"),
      cancelButtonText: t("cancel"),
      confirmButtonColor: "#1a4731",
      inputValidator: (v) => (v.trim().length < MIN_NOTE ? t("noteTooShort", { min: n(MIN_NOTE) }) : undefined),
    });
    if (isConfirmed && value) decide.mutate({ id, winner, note: value });
  }

  const rows: Row[] = list.data?.disputes ?? [];
  const d = detail.data;
  const automatic = d?.dispute.openedBy === "system";

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-headline text-2xl font-bold text-primary">{t("title")}</h1>
        <p className="text-primary/70 text-sm mt-1">{t("subtitle", { hours: n(OVERDUE_HOURS) })}</p>
      </div>

      <div className="bg-white rounded-xl border border-primary/5 shadow-sm overflow-x-auto">
        {list.isLoading ? (
          <p className="p-6 text-sm text-primary/70">{t("loading")}</p>
        ) : rows.length === 0 ? (
          <p className="p-6 text-sm text-primary/70">{t("empty")}</p>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-primary/70 border-b border-primary/5">
                <th className="px-4 py-3">{t("colTask")}</th>
                <th className="px-4 py-3">{t("colWorker")}</th>
                <th className="px-4 py-3">{t("colBuyer")}</th>
                <th className="px-4 py-3">{t("colCoins")}</th>
                <th className="px-4 py-3">{t("colAge")}</th>
                <th className="px-4 py-3">{t("colStatus")}</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r._id} className="border-b border-primary/5 last:border-0">
                  <td className="px-4 py-3">{r.submission?.taskTitle}</td>
                  <td className="px-4 py-3">{r.submission?.workerName}</td>
                  <td className="px-4 py-3">{r.submission?.taskBuyerName}</td>
                  <td className="px-4 py-3">{r.submission ? n(r.submission.payableAmount) : null}</td>
                  <td className={`px-4 py-3 ${r.overdue ? "text-red-600 font-semibold" : ""}`}>
                    {t(r.overdue ? "ageOverdue" : "age", { hours: n(r.ageHours) })}
                  </td>
                  <td className="px-4 py-3">
                    {statusText(r.status)}
                    {r.openedBy === "system" && <p className="text-xs text-primary/70">{t("automatic")}</p>}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button onClick={() => setOpen(r._id)} className="px-3 py-1.5 rounded-lg border border-primary/20 text-primary hover:border-secondary">
                      {t("review")}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {open && d && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4" onClick={() => setOpen(null)}>
          <div className="bg-white rounded-2xl shadow-2xl max-w-4xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-4" onClick={(e) => e.stopPropagation()}>
            <div className="flex justify-between items-start gap-4">
              <div>
                <h2 className="font-bold text-primary text-lg">{d.task?.title}</h2>
                <p className="text-xs text-primary/70">
                  {t(automatic ? "checkedLine" : "appealedLine", { when: formatDateTime(d.dispute.createdAt, locale), coins: n(d.submission?.payableAmount ?? 0) })}
                </p>
              </div>
              <button onClick={() => setOpen(null)} className="text-primary/70 hover:text-primary" aria-label={t("close")}>✕</button>
            </div>

            <div className="grid md:grid-cols-2 gap-4 text-sm">
              <section className="space-y-1">
                <h3 className="font-semibold text-primary">{t("taskRequirements")}</h3>
                <p>{d.task?.details}</p>
                <p className="text-primary/70"><b>{t("proofAsked")}</b> {d.task?.submissionInfo}</p>
              </section>
              <section className="space-y-1">
                <h3 className="font-semibold text-primary">{t("workerProof")}</h3>
                <p>{d.submission?.details}</p>
                {d.submission?.proofLinks?.map((u: string) => (
                  <a key={u} href={u} target="_blank" rel="noreferrer" className="block text-secondary underline break-all">{u}</a>
                ))}
                {d.submission?.proofImageUrl && (
                  <a href={d.submission.proofImageUrl} target="_blank" rel="noreferrer" className="block text-secondary underline break-all">{t("proofImage")}</a>
                )}
                {d.submission && <ProofHints aiCheck={d.submission.aiCheck} copied={d.submission.possibleDuplicateProof} />}
              </section>
              <section className="space-y-1">
                <h3 className="font-semibold text-primary">{t("buyerHeading", { name: d.buyer.name })}</h3>
                <p><b>{t("rejectedBecause")}</b> {d.submission?.rejectionReason || t("noReason")}</p>
                <p><b>{t("reply")}</b> {d.dispute.buyerStatement || t("noneYet")}</p>
                <p className="text-xs text-primary/70">
                  {t("buyerStats", { rejection: pct(d.buyer.history.rejectionRate), overturned: pct(d.buyer.history.overturnedRate) })}
                  {d.buyer.history.harshReviewer && <b className="text-red-600"> · {t("flagged")}</b>}
                </p>
                {flagsLine(d.buyer.fraudFlags)}
              </section>
              <section className="space-y-1">
                <h3 className="font-semibold text-primary">{t("workerHeading", { name: d.worker.name })}</h3>
                <p><b>{t(automatic ? "workerSide" : "appeal")}</b> {d.dispute.workerStatement || t("noneYet")}</p>
                {d.dispute.workerEvidence.map((u: string) => (
                  <a key={u} href={u} target="_blank" rel="noreferrer" className="block text-secondary underline break-all">{u}</a>
                ))}
                <p className="text-xs text-primary/70">
                  {t("workerStats", { approval: pct(d.worker.history.approvalRate), won: n(d.worker.history.disputes.won), lost: n(d.worker.history.disputes.lost) })}
                </p>
                {flagsLine(d.worker.fraudFlags)}
              </section>
            </div>

            {(d.dispute.status === "open" || d.dispute.status === "under_review") && (
              <div className="flex gap-2 flex-wrap pt-2 border-t border-primary/5">
                {d.dispute.status === "open" && (
                  <button onClick={() => claim.mutate(open)} disabled={readOnly} title={readOnly ? readOnlyTitle : undefined} className="px-4 py-2 rounded-lg border border-primary/20 text-sm disabled:opacity-50">
                    {t("startReview")}
                  </button>
                )}
                <button onClick={() => choose(open, "worker")} disabled={readOnly} title={readOnly ? readOnlyTitle : undefined} className="px-4 py-2 rounded-lg bg-primary text-white text-sm disabled:opacity-50">
                  {t("workerWins")}
                </button>
                <button onClick={() => choose(open, "buyer")} disabled={readOnly || Boolean(d.workerCanAnswerUntil)} title={readOnly ? readOnlyTitle : undefined} className="px-4 py-2 rounded-lg bg-secondary text-white text-sm disabled:opacity-50">
                  {t("buyerWins")}
                </button>
                {d.workerCanAnswerUntil && <p className="basis-full text-xs text-primary/70">{t("waitForWorker", { when: formatDateTime(d.workerCanAnswerUntil, locale) })}</p>}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
