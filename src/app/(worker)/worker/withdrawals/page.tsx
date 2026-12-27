"use client";

import { MdAccountBalanceWallet, MdPayments, MdToll } from "react-icons/md";

import { useSession } from "next-auth/react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  withdrawalSchema,
  WithdrawalFormData,
} from "@/lib/validators/withdrawal";
import axios from "axios";
import { useApiError } from "@/lib/use-api-error";
import { useValidationText } from "@/lib/use-validation-text";
import { useIdempotencyKeys } from "@/lib/use-idempotency-keys";
import toast from "react-hot-toast";
import { IWithdrawal } from "@/types";
import Badge from "@/components/ui/Badge";
import WithdrawalActions from "@/components/withdrawals/WithdrawalActions";
import { coinsToUsdWithdraw } from "@/lib/coins";
import { MIN_WITHDRAWAL_COINS } from "@/lib/constants";
import { latinDigits } from "@/lib/digits";
import { isMobileWallet, PAYOUT_METHODS, payoutMethodName } from "@/lib/payout-methods";
import { useLocale, useTranslations } from "next-intl";
import { isSharedDemoEmail } from "@/lib/demo-accounts";
import { formatDate, formatNumber, formatUsd } from "@/lib/format";
import type { Locale } from "@/i18n/config";
import CountUp from "@/components/ui/CountUp";
import Swal from "sweetalert2";

export default function WorkerWithdrawalsPage() {
  const t = useTranslations("workerWithdrawals");
  const tm = useTranslations("payoutMethods");
  const locale = useLocale() as Locale;
  const n = (v: number) => formatNumber(v, locale);
  const errorText = useApiError();
  const idem = useIdempotencyKeys();
  const te = useTranslations("errors");
  const { data: session, update } = useSession();
  const sharedDemo = isSharedDemoEmail(session?.user?.email);
  const qc = useQueryClient();

  const coins = session?.user?.coins ?? 0;
  const canWithdraw = coins >= MIN_WITHDRAWAL_COINS;

  const { data } = useQuery({
    queryKey: ["withdrawals"],
    queryFn: () => axios.get("/api/v1/withdrawals").then((r) => r.data),
  });

  // Set in the settings: then each request needs a code from the authenticator app.
  const codeOn: boolean = useQuery({ queryKey: ["worker-mfa"], queryFn: () => axios.get("/api/v1/worker/mfa").then((r) => r.data) }).data?.on ?? false;

  const withdrawals: IWithdrawal[] = data?.withdrawals ?? [];

  const {
    register,
    handleSubmit,
    watch,
    reset,
    setValue,
    formState: { errors },
  } = useForm<WithdrawalFormData>({
    
    resolver: zodResolver(withdrawalSchema),
    defaultValues: {
      coinRequested: MIN_WITHDRAWAL_COINS,
      paymentSystem: "bkash",
    },
  });

  const validation = useValidationText();

  const coinRequested = watch("coinRequested") || 0;
  const mobile = isMobileWallet(watch("paymentSystem"));
  const account = register("accountNumber");

  function onSubmit(d: WithdrawalFormData) {
    if (d.coinRequested > coins) {
      toast.error(t("insufficient", { coins: n(coins) }));
      return;
    }
    Swal.fire({
      title: t("confirmTitle"),
      html: t("confirmBody", { coins: `<strong>${n(d.coinRequested)}</strong>`, usd: n(coinsToUsdWithdraw(d.coinRequested)), system: `<strong>${payoutMethodName(tm, d.paymentSystem)}</strong>` }),
      icon: "question",
      showCancelButton: true,
      confirmButtonText: t("confirmYes"),
      cancelButtonText: t("cancel"),
      confirmButtonColor: "#1a4731",
      ...(codeOn && {
        input: "text" as const,
        inputLabel: t("codeLabel"),
        inputAttributes: { autocomplete: "one-time-code", maxlength: "32" },
        inputValidator: (value: string) => (value.trim() ? null : t("codeMissing")),
      }),
    }).then((result) => {
      if (result.isConfirmed) mutation.mutate({ d, code: codeOn ? latinDigits(String(result.value)).trim() : "" });
    });
  }

  const mutation = useMutation({
    mutationFn: ({ d, code }: { d: WithdrawalFormData; code: string }) => {
      const config = idem.config();
      return axios.post("/api/v1/withdrawals", d, code ? { headers: { ...config.headers, "X-MFA-Code": code } } : config);
    },
    onSuccess: () => {
      idem.done();
      toast.success(t("submitted"));
      reset();
      qc.invalidateQueries({ queryKey: ["withdrawals"] });
      update();
    },
    onError: (err: unknown) => {
      toast.error(errorText(err));
    },
  });

  return (
    <div className="space-y-6 max-w-3xl mx-auto">
      <div>
        <h1 className="font-headline text-2xl font-bold text-primary">
          {t("title")}
        </h1>
        <p className="text-primary/70 text-sm mt-1">
          {t("subtitle")}
        </p>
      </div>

      <div className="bg-linear-to-r from-primary to-secondary text-white rounded-xl p-5 flex items-center justify-between">
        <div>
          <p className="text-sm text-white/70">{t("available")}</p>
          <div className="flex items-baseline gap-1 mt-1">
            <span className="text-2xl font-bold">{n(coins)}</span>
            <span className="text-white/70 text-sm">{t("coins")}</span>
          </div>
          <p className="text-white/90 text-sm mt-1">
            ≈ {formatUsd(coinsToUsdWithdraw(coins), locale)}
          </p>
        </div>
        {!canWithdraw && (
          <div className="text-right">
            <p className="text-white/90 text-sm">
              {t("needMore", { n: n(MIN_WITHDRAWAL_COINS - coins) })}
            </p>
            <p className="text-white/90 text-xs">{t("toRequest")}</p>
          </div>
        )}
      </div>

      {canWithdraw ? (
        <div id="request-withdrawal" className="bg-white rounded-xl border border-primary/5 shadow-sm p-4 sm:p-6">
          <h2 className="font-bold text-primary mb-5">{t("requestTitle")}</h2>
          
          {sharedDemo && <p className="mb-5 rounded-lg bg-amber-50 text-amber-800 px-4 py-3 text-sm">{te("DEMO_NO_PERSONAL_DETAILS")}</p>}
          <form method="post" onSubmit={handleSubmit(onSubmit)}>
            <fieldset disabled={sharedDemo} className="min-w-0 space-y-4">
            <div className="grid md:grid-cols-2 gap-4">
              <div>
                <label htmlFor="withdraw-coins" className="block text-sm font-medium text-primary mb-1.5">
                  {t("coinsToWithdraw")}
                </label>
                <input
                  id="withdraw-coins"
                  {...register("coinRequested", { valueAsNumber: true })}
                  type="number"
                  min={MIN_WITHDRAWAL_COINS}
                  className="w-full px-4 py-3 rounded-lg border border-primary/20 bg-background focus:outline-none focus:ring-2 focus:ring-secondary text-primary"
                />
                {errors.coinRequested && (
                  <p className="text-red-700 text-xs mt-1">
                    {validation(errors.coinRequested.message)}
                  </p>
                )}
              </div>
              <div>
                <p className="block text-sm font-medium text-primary mb-1.5">
                  {t("usdAmount")}
                </p>
                <div className="px-4 py-3 rounded-lg border border-primary/10 bg-background text-secondary font-bold">
                  ${n(coinsToUsdWithdraw(Number(coinRequested) || 0))}
                </div>
              </div>
            </div>

            <div className="grid md:grid-cols-2 gap-4">
              <div>
                <label htmlFor="withdraw-method" className="block text-sm font-medium text-primary mb-1.5">
                  {t("method")}
                </label>
                <select
                  id="withdraw-method"
                  {...register("paymentSystem")}
                  className="w-full px-4 py-3 rounded-lg border border-primary/20 bg-background focus:outline-none focus:ring-2 focus:ring-secondary text-primary"
                >
                  {PAYOUT_METHODS.map((m) => (
                    <option key={m} value={m}>
                      {payoutMethodName(tm, m)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="withdraw-account" className="block text-sm font-medium text-primary mb-1.5">
                  {t("account")}
                </label>
                <input
                  id="withdraw-account"
                  {...account}
                  inputMode="numeric"
                  className="w-full px-4 py-3 rounded-lg border border-primary/20 bg-background focus:outline-none focus:ring-2 focus:ring-secondary text-primary tracking-widest"
                  placeholder={mobile ? "01XX XXXX XXX" : "XXXX XXXX XXXX XXXX"}
                  onChange={(e) => {
                    const raw = latinDigits(e.target.value).replace(/\D/g, "").slice(0, 20);
                    e.target.value = raw.match(/.{1,4}/g)?.join(" ") ?? raw;
                    void account.onChange(e);
                  }}
                />
                {errors.accountNumber && (
                  <p className="text-red-700 text-xs mt-1">
                    {validation(errors.accountNumber.message)}
                  </p>
                )}
              </div>
            </div>

            <button
              type="submit"
              disabled={mutation.isPending}
              className="w-full bg-primary text-white py-3 rounded-lg font-bold hover:bg-primary/90 transition-colors disabled:opacity-60"
            >
              {mutation.isPending ? t("submitting") : t("requestTitle")}
            </button>
            </fieldset>
          </form>
        </div>
      ) : (
        <div className="bg-yellow-50 border border-yellow-200 rounded-xl p-6 text-center">
          <p className="text-yellow-800 font-semibold">
            {t("needAtLeast", { n: n(MIN_WITHDRAWAL_COINS) })}
          </p>
          <p className="text-yellow-700 text-sm mt-1">
            {t("earnMore")}
          </p>
        </div>
      )}

      <div id="withdrawal-history" className="bg-white rounded-xl border border-primary/5 shadow-sm overflow-hidden">
        <div className="px-6 py-4 border-b border-primary/5 flex items-center justify-between">
          <h2 className="font-bold text-primary">{t("history")}</h2>
          {withdrawals.length > 0 && (
            <span className="text-xs text-primary/70 font-medium">
              {t("requests", { count: withdrawals.length })}
            </span>
          )}
        </div>

        {withdrawals.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-14 gap-3">
            <MdAccountBalanceWallet className="text-primary/15 text-5xl" />
            <p className="text-primary/70 text-sm">
              {t("none")}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-primary/5">
            {withdrawals.map((w) => (
              <div
                key={w._id}
                className="flex items-center gap-4 px-5 py-4 hover:bg-background/60 transition-colors"
              >
                <div className="w-10 h-10 rounded-full bg-secondary/10 flex items-center justify-center shrink-0">
                  <MdPayments className="text-secondary text-lg" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-primary">
                    {payoutMethodName(tm, w.paymentSystem)}
                  </p>
                  <p className="text-xs text-primary/70 mt-0.5">
                    {formatDate(w.createdAt, locale)}
                  </p>
                  {w.status === "rejected" && w.rejectionReason && (
                    <p className="text-xs text-red-700 mt-0.5 wrap-break-word">{t("rejectedReason", { reason: w.rejectionReason })}</p>
                  )}
                </div>
                <div className="text-right shrink-0 hidden sm:block">
                  <p className="text-xs text-primary/70 mb-0.5">{t("coinsLabel")}</p>
                  <div className="flex items-center gap-1 justify-end">
                    <MdToll className="text-sm text-amber-500" />
                    <span className="text-sm font-bold text-primary">
                      <CountUp value={w.coinRequested} />
                    </span>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-xs text-primary/70 mb-0.5">{t("amount")}</p>
                  <p className="text-sm font-extrabold text-secondary">
                    $<CountUp value={w.amount} decimals={2} />
                  </p>
                </div>
                <div className="shrink-0 text-right">
                  <Badge status={w.status} />
                  <WithdrawalActions withdrawal={w} />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
