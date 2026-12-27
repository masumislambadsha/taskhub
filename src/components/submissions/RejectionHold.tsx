"use client";

import axios from "axios";
import Swal from "sweetalert2";
import toast from "react-hot-toast";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { formatDateTime } from "@/lib/format";
import type { Locale } from "@/i18n/config";
import type { ISubmission } from "@/types";
import { useApiError } from "@/lib/use-api-error";
import { useReadOnly } from "@/hooks/useReadOnly";
import { useIdempotencyKeys } from "@/lib/use-idempotency-keys";

const small =
  "text-[11px] px-2 py-1 rounded border border-primary/20 text-primary hover:border-secondary disabled:opacity-50";

/**
 * For a rejected submission whose reward is still held: when the rejection
 * becomes final, a button to accept it now so the slot reopens at once, and a
 * button to appeal. While an appeal is open it shows that and a way to withdraw.
 * When an admin checks the rejection without an appeal, the worker can add
 * their side to that check or accept.
 */
export default function RejectionHold({ submission }: { submission: ISubmission }) {
  const t = useTranslations("rejection");
  const locale = useLocale() as Locale;
  const errorText = useApiError();
  const qc = useQueryClient();
  const { readOnly, readOnlyTitle } = useReadOnly();
  const idem = useIdempotencyKeys();
  const hold = submission.rejectionHold;
  const checked = Boolean(hold?.autoReview);
  const refresh = () => qc.invalidateQueries({ queryKey: ["worker-submissions"] });

  const accept = useMutation({
    mutationFn: () => axios.post(`/api/v1/submissions/${submission._id}/accept-rejection`),
    onSuccess: () => {
      toast.success(t("accepted"));
      refresh();
    },
    onError: (err) => toast.error(errorText(err)),
  });

  const appeal = useMutation({
    mutationFn: (v: { statement: string; evidence: string[] }) =>
      axios.post("/api/v1/disputes", { submissionId: submission._id, ...v }, idem.config(submission._id)),
    onSuccess: () => {
      idem.done(submission._id);
      toast.success(t(checked ? "sideSent" : "appealSent"));
      refresh();
    },
    onError: (err) => toast.error(errorText(err)),
  });

  const withdraw = useMutation({
    mutationFn: () =>
      axios.post(`/api/v1/disputes/${hold?.disputeId}/withdraw`),
    onSuccess: () => {
      toast.success(t(checked ? "accepted" : "withdrawn"));
      refresh();
    },
    onError: (err) => toast.error(errorText(err)),
  });

  async function startAppeal() {
    const { value, isConfirmed } = await Swal.fire({
      title: t(checked ? "addSide" : "appealTitle"),
      html:
        '<textarea id="appeal-statement" class="swal2-textarea" placeholder="' + t("statementPlaceholder") + '"></textarea>' +
        '<input id="appeal-evidence" class="swal2-input" placeholder="' + t("evidencePlaceholder") + '">',
      focusConfirm: false,
      showCancelButton: true,
      confirmButtonText: t(checked ? "sendSide" : "sendAppeal"),
      cancelButtonText: t("cancel"),
      confirmButtonColor: "#1a4731",
      preConfirm: () => {
        const statement = (document.getElementById("appeal-statement") as HTMLTextAreaElement).value.trim();
        const link = (document.getElementById("appeal-evidence") as HTMLInputElement).value.trim();
        if (statement.length < 30) {
          Swal.showValidationMessage(t("minChars"));
          return false;
        }
        return { statement, evidence: link ? [link] : [] };
      },
    });
    if (isConfirmed && value) appeal.mutate(value);
  }

  if (submission.status !== "rejected" || !hold || hold.settledAt) return null;

  if (hold.disputeId && !checked) {
    return (
      <div className="mt-1 space-y-1">
        <p className="text-[11px] text-amber-700">{t("underReview")}</p>
        <button
          onClick={() => withdraw.mutate()}
          disabled={readOnly || withdraw.isPending}
          title={readOnly ? readOnlyTitle : t("withdrawHint")}
          className={small}
        >
          {t("withdraw")}
        </button>
      </div>
    );
  }
  return (
    <div className="mt-1 space-y-1">
      {checked && <p className="text-[11px] text-amber-700">{t("adminChecks")}</p>}
      <p className="text-[11px] text-primary/70">{t(checked ? "sideUntil" : "finalOn", { when: formatDateTime(hold.windowEndsAt, locale) })}</p>
      <div className="flex gap-1 flex-wrap">
        <button
          onClick={startAppeal}
          disabled={readOnly || appeal.isPending}
          title={readOnly ? readOnlyTitle : t(checked ? "addSideHint" : "appealHint")}
          className={small}
        >
          {t(checked ? "addSide" : "appeal")}
        </button>
        <button
          onClick={() => (checked ? withdraw : accept).mutate()}
          disabled={readOnly || accept.isPending || withdraw.isPending}
          title={readOnly ? readOnlyTitle : t("acceptHint")}
          className={small}
        >
          {t("accept")}
        </button>
      </div>
    </div>
  );
}
