"use client";
import { MdClose, MdToll } from 'react-icons/md';

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import axios from "axios";
import { useIdempotencyKeys } from "@/lib/use-idempotency-keys";
import { autoApproveCountdownParts, countdownMessage } from "@/lib/countdown";
import { useLocale, useTranslations } from "next-intl";
import { formatDate, formatNumber } from "@/lib/format";
import type { Locale } from "@/i18n/config";
import { useApiError } from "@/lib/use-api-error";
import { REJECT_REASON_MAX, rejectReason } from "@/lib/validators/submission";
import { ISubmission } from "@/types";
import EmptyState from "@/components/shared/EmptyState";
import toast from "react-hot-toast";
import Swal from "sweetalert2";
import { SkeletonTable } from "@/components/ui/Skeleton";

export default function BuyerSubmissionsPage() {
  const t = useTranslations("buyerSubmissions");
  const tc = useTranslations("countdown");
  const te = useTranslations("errors");
  const locale = useLocale() as Locale;
  const n = (v: number) => formatNumber(v, locale);
  const errorText = useApiError();
  const idem = useIdempotencyKeys();
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<ISubmission | null>(null);
  const qc = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ["buyer-submissions", page],
    queryFn: () =>
      axios
        .get("/api/v1/submissions", { params: { status: "pending", page } })
        .then((r) => r.data),
  });

  const submissions: ISubmission[] = data?.submissions ?? [];
  const pages: number = data?.pages ?? 1;

  const actionMutation = useMutation({
    mutationFn: ({
      id,
      action,
      reason,
    }: {
      id: string;
      action: string;
      reason?: string;
    }) =>
      axios.patch(
        `/api/v1/submissions/${id}/status`,
        { action, reason },
        idem.config(`${id}:${action}`),
      ),
    onSuccess: (res, vars) => {
      idem.done(`${vars.id}:${vars.action}`);
      const checked = Boolean(res.data?.rejectionHold?.autoReview);
      toast.success(vars.action === "approve" ? t("approvedToast") : checked ? t("rejectedCheckedToast") : t("rejectedToast"));
      setSelected(null);
      qc.invalidateQueries({ queryKey: ["buyer-submissions"] });
    },
    onError: (err) => toast.error(errorText(err)),
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-headline text-2xl font-bold text-primary">
          {t("title")}
        </h1>
        <p className="text-primary/70 text-sm mt-1">
          {t("subtitle")}
        </p>
      </div>

      <div className="bg-white rounded-xl border border-primary/5 shadow-sm overflow-hidden">
        {isLoading ? (
          <SkeletonTable
            rows={6}
            cols={5}
            headers={[t("worker"), t("task"), t("payout"), t("submitted"), t("actions")]}
          />
        ) : submissions.length === 0 ? (
          <EmptyState
            icon="rate_review"
            title={t("emptyTitle")}
            description={t("emptyBody")}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-background border-b border-primary/5">
                <tr>
                  <th className="text-left px-6 py-3 text-xs font-bold uppercase tracking-wider text-primary/70">
                    {t("worker")}
                  </th>
                  <th className="text-left px-6 py-3 text-xs font-bold uppercase tracking-wider text-primary/70">
                    {t("task")}
                  </th>
                  <th className="text-left px-6 py-3 text-xs font-bold uppercase tracking-wider text-primary/70">
                    {t("payout")}
                  </th>
                  <th className="text-left px-6 py-3 text-xs font-bold uppercase tracking-wider text-primary/70">
                    {t("submitted")}
                  </th>
                  <th className="text-left px-6 py-3 text-xs font-bold uppercase tracking-wider text-primary/70">
                    {t("autoApprove")}
                  </th>
                  <th className="text-left px-6 py-3 text-xs font-bold uppercase tracking-wider text-primary/70">
                    {t("actions")}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-primary/5">
                {submissions.map((s) => (
                  <tr
                    key={s._id}
                    className="hover:bg-background/50 transition-colors"
                  >
                    <td className="px-6 py-4 font-medium text-primary">
                      {s.workerName}
                      {s.aiBadge === "good" && (
                        <span className="ml-2 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[10px] font-semibold align-middle" title={t("aiGoodHint")}>
                          {t("aiGood")}
                        </span>
                      )}
                      {s.aiBadge === "problem" && (
                        <span className="ml-2 px-2 py-0.5 rounded-full bg-amber-100 text-amber-700 text-[10px] font-semibold align-middle" title={(s.aiProblems ?? []).join("\n") || t("aiProblemHint")}>
                          {t("aiProblem")}
                        </span>
                      )}
                      {s.aiUsernameMismatch && (
                        <span
                          className="ml-2 px-2 py-0.5 rounded-full bg-amber-100 text-amber-700 text-[10px] font-semibold align-middle"
                          title={t("aiUsernameHint", { visible: s.aiUsernameMismatch.visible, stated: s.aiUsernameMismatch.stated })}
                        >
                          {t("aiUsername")}
                        </span>
                      )}
                      {s.possibleDuplicateProof && (
                        <span
                          className="ml-2 px-2 py-0.5 rounded-full bg-amber-100 text-amber-700 text-[10px] font-semibold align-middle"
                          title={t("dupHint")}
                        >
                          {t("dup")}
                        </span>
                      )}
                    </td>
                    <td className="px-6 py-4 text-primary/70 max-w-xs truncate">
                      {s.taskTitle}
                    </td>
                    <td className="px-6 py-4">
                      <span className="flex items-center gap-1 text-secondary font-semibold">
                        <MdToll className="text-sm text-amber-500" />
                        {n(s.payableAmount)}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-primary/70">
                      {formatDate(s.createdAt, locale)}
                    </td>
                    <td className="px-6 py-4 text-xs text-primary/70 whitespace-nowrap">
                      {countdownMessage(tc, autoApproveCountdownParts(s.autoApproveAt), n)}
                    </td>
                    <td className="px-6 py-4">
                      <button
                        onClick={() => setSelected(s)}
                        className="text-xs bg-primary text-white px-3 py-1.5 rounded-lg hover:bg-primary/90 transition-colors"
                      >
                        {t("review")}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {pages > 1 && (
        <div className="flex justify-center gap-2">
          {Array.from({ length: pages }, (_, i) => i + 1).map((p) => (
            <button
              key={p}
              onClick={() => setPage(p)}
              className={`w-9 h-9 rounded-lg text-sm font-semibold transition-colors ${page === p ? "bg-primary text-white" : "bg-white border border-primary/10 text-primary hover:border-secondary"}`}
            >
              {n(p)}
            </button>
          ))}
        </div>
      )}

      
      {selected && (
        <div
          className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4"
          onClick={() => setSelected(null)}
        >
          <div
            className="bg-white rounded-2xl shadow-2xl max-w-lg w-full p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-primary text-lg">
                {t("detailsTitle")}
              </h3>
              <button
                onClick={() => {
                  setSelected(null);
                }}
                className="text-primary/70 hover:text-primary"
              >
                <MdClose className="text-sm" />
              </button>
            </div>
            <div className="space-y-3 text-sm">
              <div>
                <span className="font-medium text-primary">{t("taskLabel")}</span>{" "}
                <span className="text-primary/70">{selected.taskTitle}</span>
              </div>
              <div>
                <span className="font-medium text-primary">{t("workerLabel")}</span>{" "}
                <span className="text-primary/70">{selected.workerName}</span>
              </div>
              <div>
                <span className="font-medium text-primary">{t("detailsLabel")}</span>
                <p className="text-primary/70 mt-1 whitespace-pre-wrap">
                  {selected.details}
                </p>
              </div>
              {selected.proofLinks && selected.proofLinks.length > 0 && (
                <div>
                  <span className="font-medium text-primary">{t("proofLinks")}</span>
                  <ul className="mt-1 space-y-1">
                    {selected.proofLinks.map((l, i) => (
                      <li key={i}>
                        <a
                          href={l}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-secondary hover:underline break-all"
                        >
                          {l}
                        </a>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {selected.proofImageUrl && (
                <div>
                  <span className="font-medium text-primary">{t("proofImage")}</span>
                  <img
                    src={selected.proofImageUrl}
                    alt={t("proofAlt")}
                    className="mt-2 rounded-lg max-h-48 object-cover"
                  />
                </div>
              )}
            </div>
            <div className="flex gap-3 pt-2">
              <button
                onClick={() =>
                  actionMutation.mutate({ id: selected._id, action: "approve" })
                }
                disabled={actionMutation.isPending}
                className="flex-1 bg-secondary text-white py-2.5 rounded-lg font-semibold hover:bg-secondary/90 disabled:opacity-60"
              >
                {t("approve")}
              </button>
              <button
                onClick={async () => {
                  const { value: reason, isConfirmed } = await Swal.fire({
                    title: t("rejectTitle"),
                    input: "textarea",
                    inputLabel: t("reasonLabel"),
                    inputPlaceholder: t("reasonPlaceholder"),
                    inputAttributes: { rows: "3", maxlength: String(REJECT_REASON_MAX) },
                    inputValidator: (v) => (rejectReason(v) ? undefined : te("REJECT_REASON_REQUIRED")),
                    showCancelButton: true,
                    confirmButtonText: t("reject"),
                    cancelButtonText: t("cancel"),
                    confirmButtonColor: "#dc2626",
                    cancelButtonColor: "#004030",
                  });
                  if (!isConfirmed) return;
                  actionMutation.mutate({
                    id: selected._id,
                    action: "reject",
                    reason,
                  });
                }}
                disabled={actionMutation.isPending}
                className="flex-1 bg-red-50 text-red-700 py-2.5 rounded-lg font-semibold hover:bg-red-100 disabled:opacity-60 transition-colors"
              >
                {t("reject")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}


