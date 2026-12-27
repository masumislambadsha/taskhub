"use client";

import { useState, type FormEvent } from "react";
import axios from "axios";
import toast from "react-hot-toast";
import Swal from "sweetalert2";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import type { Locale } from "@/i18n/config";
import { latinDigits } from "@/lib/digits";
import { formatNumber } from "@/lib/format";
import { useApiError } from "@/lib/use-api-error";
import { useIdempotencyKeys } from "@/lib/use-idempotency-keys";
import { ADJUSTMENT_REASON_MAX, ADJUSTMENT_REASON_MIN, MAX_ADJUSTMENT } from "@/lib/validators/coin-adjustment";
import type { LedgerUser } from "./Movements";

const FIELD = "mt-1 w-full px-3 py-2 rounded-lg border border-primary/20 bg-background text-sm text-primary";

/** Adds coins to a user's balance or takes some away, with a reason the user reads. */
export default function AdjustBalance({ user, onDone }: { user: LedgerUser; onDone: () => void }) {
  const t = useTranslations("adminLedger.adjust");
  const tu = useTranslations("adminLedger.user");
  const tc = useTranslations("common");
  const errorText = useApiError();
  const locale = useLocale() as Locale;
  const n = (v: number) => formatNumber(v, locale);
  const qc = useQueryClient();
  const keys = useIdempotencyKeys();
  const [take, setTake] = useState(false);
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [tried, setTried] = useState(false);

  const coins = /^\d{1,9}$/.test(amount) ? Number(amount) : 0;
  const after = user.coins + (take ? -coins : coins);
  const amountProblem =
    coins < 1 || coins > MAX_ADJUSTMENT ? t("amountInvalid", { max: n(MAX_ADJUSTMENT) }) : after < 0 ? t("tooMany", { name: user.name, coins: n(user.coins) }) : "";
  const reasonProblem = reason.trim().length < ADJUSTMENT_REASON_MIN ? t("reasonShort", { min: n(ADJUSTMENT_REASON_MIN) }) : "";

  const save = useMutation({
    mutationFn: () => {
      const change = { delta: take ? -coins : coins, reason: reason.trim() };
      // The same key for the same change, so that a second try after a lost answer does not count twice.
      return axios.post<{ coins: number }>(`/api/v1/admin/users/${user._id}/coins`, { ...change, requestId: keys.keyFor(JSON.stringify(change)) });
    },
    onSuccess: ({ data }) => {
      toast.success(t("done", { name: user.name, coins: n(data.coins) }));
      qc.invalidateQueries({ queryKey: ["admin-ledger"] });
      qc.invalidateQueries({ queryKey: ["admin-users"] });
      onDone();
    },
    onError: (err) => toast.error(errorText(err)),
  });

  async function submit(e: FormEvent) {
    e.preventDefault();
    setTried(true);
    if (amountProblem || reasonProblem) return;
    const question = t(take ? "confirmTake" : "confirmAdd", { name: user.name, coins: n(coins) });
    const { isConfirmed } = await Swal.fire({
      title: tu("change"),
      text: `${question} ${t("confirmText", { coins: n(after) })}`,
      icon: "question",
      showCancelButton: true,
      confirmButtonText: t("confirmYes"),
      cancelButtonText: tc("cancel"),
      confirmButtonColor: "#4a9782",
      cancelButtonColor: "#004030",
      background: "#fff9e5",
      color: "#00281d",
    });
    if (isConfirmed) save.mutate();
  }

  const problem = (id: string, text: string) =>
    tried && text ? (
      <p id={id} className="text-xs text-red-700 mt-1">
        {text}
      </p>
    ) : null;

  return (
    <form onSubmit={submit} noValidate className="mt-5 pt-5 border-t border-primary/5 space-y-4">
      <fieldset className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-primary">
        <legend className="sr-only">{t("direction")}</legend>
        {[false, true].map((value) => (
          <label key={String(value)} className="flex items-center gap-2">
            <input type="radio" name="direction" checked={take === value} onChange={() => setTake(value)} className="accent-secondary w-4 h-4" />
            {t(value ? "take" : "add")}
          </label>
        ))}
      </fieldset>
      <div className="grid gap-4 sm:grid-cols-[10rem_1fr]">
        <div>
          <label className="text-sm font-semibold text-primary">
            {t("amount")}
            <input
              inputMode="numeric"
              autoComplete="off"
              value={amount}
              onChange={(e) => setAmount(latinDigits(e.target.value).replace(/\D/g, ""))}
              aria-invalid={tried && !!amountProblem}
              aria-describedby="adjust-amount-note"
              className={FIELD}
            />
          </label>
          <div id="adjust-amount-note">
            {problem("adjust-amount-problem", amountProblem)}
            {!amountProblem && <p className="text-xs text-primary/70 mt-1">{t("after", { coins: n(after) })}</p>}
          </div>
        </div>
        <div>
          <label className="text-sm font-semibold text-primary">
            {t("reason")}
            <input
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              maxLength={ADJUSTMENT_REASON_MAX}
              aria-invalid={tried && !!reasonProblem}
              aria-describedby="adjust-reason-note"
              className={FIELD}
            />
          </label>
          <div id="adjust-reason-note">
            {problem("adjust-reason-problem", reasonProblem)}
            <p className="text-xs text-primary/70 mt-1">{t("reasonHint", { name: user.name })}</p>
          </div>
        </div>
      </div>
      <button disabled={save.isPending} className="px-5 py-2 rounded-lg bg-primary text-white text-sm font-semibold disabled:opacity-50">
        {t(take ? "take" : "add")}
      </button>
    </form>
  );
}
