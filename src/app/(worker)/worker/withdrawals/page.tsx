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
import { useIdempotencyKeys } from "@/lib/use-idempotency-keys";
import toast from "react-hot-toast";
import { IWithdrawal } from "@/types";
import Badge from "@/components/ui/Badge";
import WithdrawalActions from "@/components/withdrawals/WithdrawalActions";
import { coinsToUsdWithdraw } from "@/lib/coins";
import { MIN_WITHDRAWAL_COINS, PAYMENT_GATEWAYS } from "@/lib/constants";
import { useLocale, useTranslations } from "next-intl";
import { formatDate, formatNumber } from "@/lib/format";
import type { Locale } from "@/i18n/config";
import CountUp from "@/components/ui/CountUp";
import Swal from "sweetalert2";
import type { Selection } from "@heroui/react";
import {
  Dropdown,
  DropdownMenu,
  DropdownPopover,
  DropdownSection,
  DropdownItem,
  DropdownItemIndicator,
  Button,
  Label,
} from "@heroui/react";
import BkashIcon from "@/components/icons/BkashIcon";
import { SiStripe } from "react-icons/si";

export default function WorkerWithdrawalsPage() {
  const t = useTranslations("workerWithdrawals");
  const locale = useLocale() as Locale;
  const n = (v: number) => formatNumber(v, locale);
  const errorText = useApiError();
  const idem = useIdempotencyKeys();
  const { data: session, update } = useSession();
  const qc = useQueryClient();

  const coins = session?.user?.coins ?? 0;
  const canWithdraw = coins >= MIN_WITHDRAWAL_COINS;

  const { data } = useQuery({
    queryKey: ["withdrawals"],
    queryFn: () => axios.get("/api/v1/withdrawals").then((r) => r.data),
  });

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
      paymentSystem: "stripe",
    },
  });

  // The shared Zod schema carries English sentences; these are the ones this form can show.
  const VALIDATION: Record<string, string> = {
    "Minimum 200 coins required": "minCoins",
    "Select a payment method": "needMethod",
    "Account number is required": "needAccount",
  };
  const validation = (m?: string) => (m && VALIDATION[m] ? t(`validation.${VALIDATION[m]}`) : m);

  const coinRequested = watch("coinRequested") || 0;
  const paymentSystem = watch("paymentSystem") || "stripe";

  function onSubmit(d: WithdrawalFormData) {
    if (d.coinRequested > coins) {
      toast.error(t("insufficient", { coins: n(coins) }));
      return;
    }
    Swal.fire({
      title: t("confirmTitle"),
      html: t("confirmBody", { coins: `<strong>${n(d.coinRequested)}</strong>`, usd: n(coinsToUsdWithdraw(d.coinRequested)), system: `<strong>${d.paymentSystem}</strong>` }),
      icon: "question",
      showCancelButton: true,
      confirmButtonText: t("confirmYes"),
      cancelButtonText: t("cancel"),
      confirmButtonColor: "#1a4731",
    }).then((result) => {
      if (result.isConfirmed) mutation.mutate(d);
    });
  }

  const mutation = useMutation({
    mutationFn: (d: WithdrawalFormData) =>
      axios.post("/api/v1/withdrawals", d, idem.config()),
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
        <p className="text-primary/60 text-sm mt-1">
          {t("subtitle")}
        </p>
      </div>

      <div className="bg-linear-to-r from-primary to-secondary text-white rounded-xl p-5 flex items-center justify-between">
        <div>
          <p className="text-sm text-white/70">{t("available")}</p>
          <div className="flex items-baseline gap-1 mt-1">
            <span className="text-2xl font-bold">{n(coins)}</span>
            <span className="text-white/60 text-sm">{t("coins")}</span>
          </div>
          <p className="text-secondary text-sm mt-1">
            ≈ ${n(coinsToUsdWithdraw(coins))} USD
          </p>
        </div>
        {!canWithdraw && (
          <div className="text-right">
            <p className="text-white/70 text-sm">
              {t("needMore", { n: n(MIN_WITHDRAWAL_COINS - coins) })}
            </p>
            <p className="text-white/50 text-xs">{t("toRequest")}</p>
          </div>
        )}
      </div>

      {canWithdraw ? (
        <div id="request-withdrawal" className="bg-white rounded-xl border border-primary/5 shadow-sm p-4 sm:p-6">
          <h2 className="font-bold text-primary mb-5">{t("requestTitle")}</h2>
          
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div className="grid md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-primary mb-1.5">
                  {t("coinsToWithdraw")}
                </label>
                <input
                  {...register("coinRequested", { valueAsNumber: true })}
                  type="number"
                  min={MIN_WITHDRAWAL_COINS}
                  className="w-full px-4 py-3 rounded-lg border border-primary/20 bg-background focus:outline-none focus:ring-2 focus:ring-secondary text-primary"
                />
                {errors.coinRequested && (
                  <p className="text-red-500 text-xs mt-1">
                    {validation(errors.coinRequested.message)}
                  </p>
                )}
              </div>
              <div>
                <label className="block text-sm font-medium text-primary mb-1.5">
                  {t("usdAmount")}
                </label>
                <div className="px-4 py-3 rounded-lg border border-primary/10 bg-background text-secondary font-bold">
                  ${n(coinsToUsdWithdraw(Number(coinRequested) || 0))}
                </div>
              </div>
            </div>

            <div className="grid md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-primary mb-1.5">
                  {t("method")}
                </label>
                <Dropdown>
                  <Button
                    variant="secondary"
                    className="w-full justify-between px-4 py-6 rounded-lg border border-primary/20 bg-background text-primary"
                  >
                    <GatewayOption gateway={paymentSystem} />
                  </Button>
                  <DropdownPopover className="min-w-[220px] bg-transparent backdrop-blur-sm">
                    <DropdownMenu
                      selectedKeys={new Set([paymentSystem])}
                      selectionMode="single"
                      onSelectionChange={(keys: Selection) => {
                        const val = Array.from(keys)[0] as string;
                        setValue(
                          "paymentSystem",
                          val as WithdrawalFormData["paymentSystem"],
                        );
                      }}
                    >
                      <DropdownSection>
                        {PAYMENT_GATEWAYS.map((g) => (
                          <DropdownItem key={g} id={g} textValue={g}>
                            <DropdownItemIndicator />
                            <Label>
                              <GatewayOption gateway={g} />
                            </Label>
                          </DropdownItem>
                        ))}
                      </DropdownSection>
                    </DropdownMenu>
                  </DropdownPopover>
                </Dropdown>
              </div>
              <div>
                <label className="block text-sm font-medium text-primary mb-1.5">
                  {t("account")}
                </label>
                <input
                  {...register("accountNumber")}
                  className="w-full px-4 py-3 rounded-lg border border-primary/20 bg-background focus:outline-none focus:ring-2 focus:ring-secondary text-primary tracking-widest"
                  placeholder="XXXX XXXX XXXX XXXX"
                  maxLength={19}
                  onChange={(e) => {
                    const raw = e.target.value.replace(/\D/g, "").slice(0, 16);
                    const formatted = raw.match(/.{1,4}/g)?.join(" ") ?? raw;
                    e.target.value = formatted;
                  }}
                />
                {errors.accountNumber && (
                  <p className="text-red-500 text-xs mt-1">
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
            <span className="text-xs text-primary/40 font-medium">
              {t("requests", { count: withdrawals.length })}
            </span>
          )}
        </div>

        {withdrawals.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-14 gap-3">
            <MdAccountBalanceWallet className="text-primary/15 text-5xl" />
            <p className="text-primary/40 text-sm">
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
                  <p className="text-sm font-semibold text-primary capitalize">
                    {w.paymentSystem}
                  </p>
                  <p className="text-xs text-primary/40 mt-0.5">
                    {formatDate(w.createdAt, locale)}
                  </p>
                </div>
                <div className="text-right shrink-0 hidden sm:block">
                  <p className="text-xs text-primary/40 mb-0.5">{t("coinsLabel")}</p>
                  <div className="flex items-center gap-1 justify-end">
                    <MdToll className="text-sm text-amber-500" />
                    <span className="text-sm font-bold text-primary">
                      <CountUp value={w.coinRequested} />
                    </span>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-xs text-primary/40 mb-0.5">{t("amount")}</p>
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

function GatewayOption({ gateway }: { gateway: string }) {
  if (gateway === "stripe") {
    return (
      <span className="flex items-center gap-2 text-[#635BFF]">
        <SiStripe size={18} />
        <span className="font-semibold text-sm">Stripe</span>
      </span>
    );
  }
  if (gateway === "bkash") {
    return (
      <span className="flex items-center justify-center bg-[#E2136E] rounded px-2 py-0.5">
        <BkashIcon height={18} />
      </span>
    );
  }
  
  return (
    <img
      src="/sslcommerz-logo.png"
      alt="SSLCommerz"
      style={{ height: 22, width: "auto" }}
    />
  );
}
