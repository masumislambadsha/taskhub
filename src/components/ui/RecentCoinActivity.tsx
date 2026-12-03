"use client";

import { useQuery } from "@tanstack/react-query";
import axios from "axios";
import { useLocale, useTranslations } from "next-intl";
import { formatDate, formatNumber } from "@/lib/format";
import type { Locale } from "@/i18n/config";

interface WalletItem {
  id: string;
  type: string;
  amount: number;
  createdAt: string;
  taskId?: string;
  paymentId?: string;
  withdrawalId?: string;
  submissionId?: string;
}

function reference(item: WalletItem, t: (k: string, p?: Record<string, string>) => string): string | null {
  const id = item.withdrawalId ?? item.paymentId ?? item.taskId ?? item.submissionId;
  if (!id) return null;
  const kind = item.withdrawalId ? "refWithdrawal" : item.paymentId ? "refPayment" : "refTask";
  return t(kind, { id: id.slice(-6).toUpperCase() });
}

/** A short list of the signed-in user's latest coin movements, from the ledger. */
export default function RecentCoinActivity({ limit = 8 }: { limit?: number }) {
  const t = useTranslations("coinActivity");
  const locale = useLocale() as Locale;
  const { data, isLoading, isError } = useQuery({
    queryKey: ["wallet-transactions", limit],
    queryFn: () =>
      axios
        .get<{ items: WalletItem[] }>("/api/v1/wallet/transactions", {
          params: { limit },
        })
        .then((r) => r.data.items),
  });

  return (
    <div>
      <h2 className="font-headline text-xl font-bold text-primary">
        {t("title")}
      </h2>
      <div className="bg-white rounded-xl border border-primary/5 shadow-sm mt-3 divide-y divide-primary/5">
        {isLoading ? (
          <p className="p-5 text-sm text-primary/40">{t("loading")}</p>
        ) : isError ? (
          <p className="p-5 text-sm text-primary/40">
            {t("error")}
          </p>
        ) : !data || data.length === 0 ? (
          <p className="p-5 text-sm text-primary/40">{t("none")}</p>
        ) : (
          data.map((item) => {
            const ref = reference(item, t);
            const positive = item.amount > 0;
            return (
              <div
                key={item.id}
                className="flex items-center justify-between gap-3 px-4 py-3 sm:px-5"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-primary truncate">
                    {t.has(`types.${item.type}`) ? t(`types.${item.type}`) : t("types.other")}
                  </p>
                  <p className="text-xs text-primary/40">
                    {formatDate(item.createdAt, locale)}
                    {ref ? ` · ${ref}` : ""}
                  </p>
                </div>
                <span
                  className={`shrink-0 font-bold font-headline text-sm ${positive ? "text-secondary" : "text-red-500"}`}
                >
                  {positive ? "+" : ""}
                  {formatNumber(item.amount, locale)} {t("coins")}
                </span>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
