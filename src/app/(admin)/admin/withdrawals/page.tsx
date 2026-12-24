"use client";
import { MdChevronLeft, MdChevronRight, MdToll } from "react-icons/md";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { payoutMethodName } from "@/lib/payout-methods";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useReadOnly } from "@/hooks/useReadOnly";
import axios from "axios";
import { useApiError } from "@/lib/use-api-error";
import { useIdempotencyKeys } from "@/lib/use-idempotency-keys";
import { IWithdrawal } from "@/types";
import Badge from "@/components/ui/Badge";
import RiskReasons from "@/components/withdrawals/RiskReasons";
import { formatDate, formatNumber } from "@/lib/format";
import type { Locale } from "@/i18n/config";
import EmptyState from "@/components/shared/EmptyState";
import toast from "react-hot-toast";
import CountUp from "@/components/ui/CountUp";
import Swal from "sweetalert2";

// Matches MIN_REASON_LENGTH in the withdrawal flow, which the server enforces.
const MIN_REASON = 5;

export default function AdminWithdrawalsPage() {
  const t = useTranslations("adminWithdrawals");
  const tm = useTranslations("payoutMethods");
  const locale = useLocale() as Locale;
  const n = (v: number) => formatNumber(v, locale);
  const errorText = useApiError();
  const idem = useIdempotencyKeys();
  const [page, setPage] = useState(1);
  const qc = useQueryClient();
  const { readOnly } = useReadOnly();

  const { data, isLoading } = useQuery({
    queryKey: ["admin-withdrawals", page],
    queryFn: () =>
      axios
        .get("/api/v1/withdrawals", { params: { page, sort: "risk" } })
        .then((r) => r.data),
  });

  const withdrawals: IWithdrawal[] = data?.withdrawals ?? [];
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
        `/api/v1/withdrawals/${id}/approve`,
        { action, reason },
        idem.config(`${id}:${action}`),
      ),
    onSuccess: (_, vars) => {
      idem.done(`${vars.id}:${vars.action}`);
      toast.success(
        vars.action === "approve" ? t("approved") : t("rejected"),
      );
      qc.invalidateQueries({ queryKey: ["admin-withdrawals"] });
    },
    onError: (err: unknown) => {
      toast.error(errorText(err));
    },
  });

  async function handleReject(w: IWithdrawal) {
    const { value: reason, isConfirmed } = await Swal.fire({
      title: t("rejectTitle"),
      input: "textarea",
      inputLabel: t("rejectLabel"),
      inputPlaceholder: t("rejectPlaceholder"),
      inputAttributes: { rows: "3" },
      inputValidator: (v) =>
        (v ?? "").trim().length < MIN_REASON ? t("rejectShort", { min: n(MIN_REASON) }) : undefined,
      showCancelButton: true,
      confirmButtonText: t("reject"),
      cancelButtonText: t("cancel"),
      confirmButtonColor: "#dc2626",
      cancelButtonColor: "#004030",
    });
    if (!isConfirmed) return;
    actionMutation.mutate({
      id: w._id,
      action: "reject",
      reason: reason || undefined,
    });
  }

  const payMutation = useMutation({
    mutationFn: ({ id, transactionId }: { id: string; transactionId: string }) =>
      axios.post(`/api/v1/withdrawals/${id}/pay`, { transactionId }),
    onSuccess: () => {
      toast.success(t("paid"));
      qc.invalidateQueries({ queryKey: ["admin-withdrawals"] });
    },
    onError: (err: unknown) => toast.error(errorText(err)),
  });

  async function handlePay(w: IWithdrawal) {
    const { value, isConfirmed } = await Swal.fire({
      title: t("payTitle"),
      text: t("payText", {
        system: payoutMethodName(tm, w.paymentSystem),
        account: w.accountNumber,
        amount: `$${formatNumber(w.amount, locale, { maximumFractionDigits: 2 })}`,
      }),
      input: "text",
      inputPlaceholder: t("payPlaceholder"),
      inputValidator: (v) =>
        (v ?? "").trim().length < 3 ? t("payValidation") : undefined,
      showCancelButton: true,
      confirmButtonText: t("payConfirm"),
      cancelButtonText: t("cancel"),
      confirmButtonColor: "#1a4731",
    });
    if (isConfirmed && value) payMutation.mutate({ id: w._id, transactionId: value });
  }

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
          <div className="divide-y divide-primary/5">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="flex items-center gap-4 px-5 py-4">
                <div className="w-10 h-10 rounded-full bg-slate-100 animate-pulse shrink-0" />
                <div className="flex-1 space-y-2">
                  <div className="h-4 w-36 bg-slate-100 rounded animate-pulse" />
                  <div className="h-3 w-24 bg-slate-100 rounded animate-pulse" />
                </div>
                <div className="h-6 w-20 bg-slate-100 rounded-full animate-pulse" />
              </div>
            ))}
          </div>
        ) : withdrawals.length === 0 ? (
          <EmptyState
            icon="account_balance"
            title={t("emptyTitle")}
            description={t("emptyBody")}
          />
        ) : (
          <>
            
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-background border-b border-primary/5">
                  <tr>
                    {[
                      "worker",
                      "coins",
                      "amount",
                      "method",
                      "account",
                      "status",
                      "date",
                      "actions",
                    ].map((h) => (
                      <th
                        key={h}
                        className="text-left px-6 py-3 text-xs font-bold uppercase tracking-wider text-primary/70"
                      >
                        {t(`col.${h}`)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-primary/5">
                  {withdrawals.map((w) => (
                    <tr
                      key={w._id}
                      className="hover:bg-background/50 transition-colors"
                    >
                      <td className="px-6 py-4">
                        <p className="font-medium text-primary">
                          {w.workerName}
                        </p>
                        <p className="text-xs text-primary/70">
                          {w.workerEmail}
                        </p>
                      </td>
                      <td className="px-6 py-4 font-semibold text-primary">
                        <CountUp value={w.coinRequested} locale={locale} />
                      </td>
                      <td className="px-6 py-4 font-semibold text-secondary">
                        $<CountUp value={w.amount} decimals={2} locale={locale} />
                      </td>
                      <td className="px-6 py-4 text-primary/70">
                        {payoutMethodName(tm, w.paymentSystem)}
                      </td>
                      <td className="px-6 py-4 text-primary/70 font-mono max-w-[120px] truncate">
                        {w.accountNumber}
                      </td>
                      <td className="px-6 py-4">
                        <Badge status={w.status} />
                        {(w.status === "pending" || w.status === "awaiting_confirmation") && (
                          <RiskReasons withdrawal={w} />
                        )}
                        {w.externalTransactionId && (
                          <p className="mt-1 text-[11px] text-primary/70">{t("ref", { id: w.externalTransactionId })}</p>
                        )}
                      </td>
                      <td className="px-6 py-4 text-primary/70 text-xs whitespace-nowrap">
                        {formatDate(w.createdAt, locale)}
                      </td>
                      <td className="px-6 py-4">
                        {w.status === "approved" && (
                          <button
                            onClick={() => handlePay(w)}
                            disabled={payMutation.isPending || readOnly}
                            title={readOnly ? t("readOnly") : undefined}
                            className="text-xs px-3 py-1.5 rounded-lg font-medium bg-primary text-white hover:bg-primary/90 transition-colors disabled:opacity-60"
                          >
                            {t("markPaid")}
                          </button>
                        )}
                        {w.status === "pending" && (
                          <div className="flex items-center gap-2">
                            <button
                              onClick={() =>
                                actionMutation.mutate({
                                  id: w._id,
                                  action: "approve",
                                })
                              }
                              disabled={actionMutation.isPending || readOnly}
 title={readOnly ? t("readOnly") : undefined}
                              className="text-xs px-3 py-1.5 rounded-lg font-medium bg-green-50 text-green-700 hover:bg-green-100 border border-green-200 transition-colors disabled:opacity-60"
                            >
                              {t("approve")}
                            </button>
                            <button
                              onClick={() => handleReject(w)}
                              disabled={actionMutation.isPending || readOnly}
 title={readOnly ? t("readOnly") : undefined}
                              className="text-xs px-3 py-1.5 rounded-lg font-medium bg-red-50 text-red-700 hover:bg-red-100 border border-red-200 transition-colors disabled:opacity-60"
                            >
                              {t("reject")}
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            
            <div className="md:hidden divide-y divide-primary/5">
              {withdrawals.map((w) => (
                <div
                  key={w._id}
                  className="px-4 py-4 space-y-3 hover:bg-background/60 transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-full bg-secondary/10 flex items-center justify-center shrink-0 text-secondary font-bold text-sm">
                      {w.workerName?.[0]?.toUpperCase()}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold text-primary text-sm truncate">
                        {w.workerName}
                      </p>
                      <p className="text-xs text-primary/70 truncate">
                        {w.workerEmail}
                      </p>
                    </div>
                    <Badge status={w.status} />
                  </div>
                  <div className="flex flex-wrap items-center gap-2 pl-12">
                    <div className="flex items-center gap-1 bg-amber-50 px-2 py-1 rounded-lg">
                      <MdToll className="text-sm text-amber-500" />
                      <span className="text-xs font-bold text-primary">
                        <CountUp value={w.coinRequested} locale={locale} />
                      </span>
                    </div>
                    <div className="bg-secondary/10 px-2 py-1 rounded-lg">
                      <span className="text-xs font-extrabold text-secondary">
                        $<CountUp value={w.amount} decimals={2} locale={locale} />
                      </span>
                    </div>
                    <span className="text-xs text-primary/70">
                      {payoutMethodName(tm, w.paymentSystem)}
                    </span>
                    <span className="text-xs text-primary/70">
                      {formatDate(w.createdAt, locale)}
                    </span>
                  </div>
                  {w.status === "approved" && (
                    <div className="pl-12">
                      <button
                        onClick={() => handlePay(w)}
                        disabled={payMutation.isPending || readOnly}
                        title={readOnly ? t("readOnly") : undefined}
                        className="w-full text-xs py-1.5 rounded-lg font-medium bg-primary text-white disabled:opacity-60"
                      >
                        {t("markPaid")}
                      </button>
                    </div>
                  )}
                  {w.status === "pending" && (
                    <div className="flex gap-2 pl-12">
                      <button
                        onClick={() =>
                          actionMutation.mutate({
                            id: w._id,
                            action: "approve",
                          })
                        }
                        disabled={actionMutation.isPending || readOnly}
 title={readOnly ? t("readOnly") : undefined}
                        className="flex-1 text-xs py-1.5 rounded-lg font-medium bg-green-50 text-green-700 hover:bg-green-100 border border-green-200 transition-colors disabled:opacity-60"
                      >
                        {t("approve")}
                      </button>
                      <button
                        onClick={() => handleReject(w)}
                        disabled={actionMutation.isPending || readOnly}
 title={readOnly ? t("readOnly") : undefined}
                        className="flex-1 text-xs py-1.5 rounded-lg font-medium bg-red-50 text-red-700 hover:bg-red-100 border border-red-200 transition-colors disabled:opacity-60"
                      >
                        {t("reject")}
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      
      {pages > 1 && (
        <div className="flex justify-center gap-2 flex-wrap">
          <button
            aria-label={t("previous")}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page === 1}
            className="w-9 h-9 rounded-lg text-sm font-semibold border border-primary/10 bg-white text-primary hover:border-secondary disabled:opacity-30 transition-colors flex items-center justify-center"
          >
            <MdChevronLeft className="text-xl" />
          </button>
          {Array.from({ length: pages }, (_, i) => i + 1).map((p) => (
            <button
              key={p}
              onClick={() => setPage(p)}
              className={`w-9 h-9 rounded-lg text-sm font-semibold transition-colors ${
                page === p
                  ? "bg-primary text-white"
                  : "bg-white border border-primary/10 text-primary hover:border-secondary"
              }`}
            >
              {n(p)}
            </button>
          ))}
          <button
            aria-label={t("next")}
            onClick={() => setPage((p) => Math.min(pages, p + 1))}
            disabled={page === pages}
            className="w-9 h-9 rounded-lg text-sm font-semibold border border-primary/10 bg-white text-primary hover:border-secondary disabled:opacity-30 transition-colors flex items-center justify-center"
          >
            <MdChevronRight className="text-xl" />
          </button>
        </div>
      )}
    </div>
  );
}
