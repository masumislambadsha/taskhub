"use client";

import axios from "axios";
import toast from "react-hot-toast";
import Swal from "sweetalert2";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { IWithdrawal } from "@/types";
import { useTranslations } from "next-intl";
import { useApiError } from "@/lib/use-api-error";
import { useReadOnly } from "@/hooks/useReadOnly";

const small =
  "text-[11px] px-2 py-1 rounded border border-primary/20 text-primary hover:border-secondary disabled:opacity-50";

/**
 * What a worker can do with a withdrawal that has not been approved yet:
 * ask for a new confirmation email, or cancel it and get the coins back.
 */
export default function WithdrawalActions({ withdrawal }: { withdrawal: IWithdrawal }) {
  const t = useTranslations("withdrawalActions");
  const errorText = useApiError();
  const qc = useQueryClient();
  const { readOnly, readOnlyTitle } = useReadOnly();
  const refresh = () => qc.invalidateQueries({ queryKey: ["withdrawals"] });

  const resend = useMutation({
    mutationFn: () => axios.post(`/api/v1/withdrawals/${withdrawal._id}/resend`),
    onSuccess: () => toast.success(t("resent")),
    onError: (err) => toast.error(errorText(err)),
  });
  const cancel = useMutation({
    mutationFn: () => axios.post(`/api/v1/withdrawals/${withdrawal._id}/cancel`),
    onSuccess: () => {
      toast.success(t("cancelled"));
      refresh();
    },
    onError: (err) => toast.error(errorText(err)),
  });

  async function confirmCancel() {
    const { isConfirmed } = await Swal.fire({
      title: t("cancelTitle"),
      text: t("cancelText"),
      icon: "question",
      showCancelButton: true,
      confirmButtonText: t("cancelConfirm"),
      cancelButtonText: t("keep"),
      confirmButtonColor: "#dc2626",
    });
    if (isConfirmed) cancel.mutate();
  }

  const { status } = withdrawal;
  if (status !== "awaiting_confirmation" && status !== "pending") return null;
  return (
    <div className="mt-1 space-y-1">
      {status === "awaiting_confirmation" && (
        <p className="text-[11px] text-orange-700">{t("checkEmail")}</p>
      )}
      <div className="flex gap-1 flex-wrap justify-end">
        {status === "awaiting_confirmation" && (
          <button
            onClick={() => resend.mutate()}
            disabled={readOnly || resend.isPending}
            title={readOnly ? readOnlyTitle : t("resendHint")}
            className={small}
          >
            {t("resend")}
          </button>
        )}
        <button
          onClick={confirmCancel}
          disabled={readOnly || cancel.isPending}
          title={readOnly ? readOnlyTitle : t("cancelHint")}
          className={small}
        >
          {t("cancel")}
        </button>
      </div>
    </div>
  );
}
