"use client";

import axios from "axios";
import Link from "next/link";
import toast from "react-hot-toast";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { MdCheckCircle, MdError, MdHelp } from "react-icons/md";
import { useReadOnly } from "@/hooks/useReadOnly";
import type { Locale } from "@/i18n/config";
import { formatDateTime, formatNumber } from "@/lib/format";
import type { TrialBalance } from "@/lib/ledger/books";
import { useApiError } from "@/lib/use-api-error";
import { ledgerHref } from "./search";
import { useAccountName } from "./useAccountName";

interface Overview {
  balance: TrialBalance;
  lastCheck: { checkedAt: string; ok: boolean; mismatches: number; sample: string[] } | null;
}

/** The result of the last check, a button for a new one, and the balance of every kind of account. */
export default function Books() {
  const t = useTranslations("adminLedger.books");
  const tl = useTranslations("adminLedger");
  const accountName = useAccountName();
  const errorText = useApiError();
  const locale = useLocale() as Locale;
  const n = (v: number) => formatNumber(v, locale);
  const qc = useQueryClient();
  const { readOnly, readOnlyTitle } = useReadOnly();
  const { data, error } = useQuery({
    queryKey: ["admin-ledger", "overview"],
    queryFn: () => axios.get<Overview>("/api/v1/admin/ledger/overview").then((r) => r.data),
    retry: false,
  });
  const check = useMutation({
    mutationFn: () => axios.post("/api/v1/admin/ledger/reconcile"),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin-ledger", "overview"] }),
    onError: (err) => toast.error(errorText(err)),
  });

  const last = data?.lastCheck;
  const [Icon, color] = !last ? [MdHelp, "text-amber-700"] : last.ok ? [MdCheckCircle, "text-secondary"] : [MdError, "text-red-700"];

  return (
    <section className="bg-white rounded-xl border border-primary/5 shadow-sm">
      <div className="p-5 space-y-3">
        <h2 className="font-headline text-lg font-bold text-primary">{t("title")}</h2>
        {!data ? (
          <p className={`text-sm ${error ? "text-red-600" : "text-primary/70"}`}>{error ? errorText(error) : tl("loading")}</p>
        ) : (
          <>
            <div role="status">
              <p className={`flex items-start gap-2 text-sm font-semibold ${color}`}>
                <Icon aria-hidden="true" className="text-xl shrink-0" />
                {!last ? t("never") : last.ok ? t("balanced") : t("mismatch", { count: last.mismatches })}
              </p>
              {last && <p className="text-xs text-primary/70 mt-1">{t("lastCheck", { date: formatDateTime(last.checkedAt, locale) })}</p>}
            </div>
            {last && last.sample.length > 0 && (
              <div className="text-xs text-primary/70">
                <p>{t("lookAt")}</p>
                <ul lang="en" className="mt-1 space-y-1 font-mono break-all">
                  {last.sample.map((id) => (
                    <li key={id}>
                      <Link href={ledgerHref({ account: id })} className="text-secondary underline">
                        {id}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <button
              onClick={() => check.mutate()}
              disabled={readOnly || check.isPending}
              title={readOnlyTitle}
              className="px-4 py-2 rounded-lg border border-primary/20 text-sm font-semibold text-primary hover:border-secondary disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {check.isPending ? t("checking") : t("checkNow")}
            </button>
            <p className="text-xs text-primary/70">{t("hint")}</p>
          </>
        )}
      </div>

      {data && (
        <div className="border-t border-primary/5 pb-4">
          <table className="w-full text-sm">
            <caption className="text-left font-semibold text-primary px-5 pt-4 pb-1">{t("balances")}</caption>
            <thead className="sr-only">
              <tr>
                <th scope="col">{t("colAccount")}</th>
                <th scope="col">{t("colCoins")}</th>
              </tr>
            </thead>
            <tbody>
              {data.balance.rows.map((row) => (
                <tr key={row.account} className="border-b border-primary/5">
                  <th scope="row" className="px-5 py-2 text-left font-normal text-primary/80">
                    {row.account.startsWith("system:") ? (
                      <Link href={ledgerHref({ account: row.account })} className="hover:text-secondary underline decoration-primary/20 underline-offset-2">
                        {accountName(row.account)}
                      </Link>
                    ) : (
                      accountName(row.account)
                    )}
                  </th>
                  <td className="px-5 py-2 text-right tabular-nums text-primary">{n(row.balance)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <th scope="row" className="px-5 py-2 text-left font-bold text-primary">{t("total")}</th>
                <td className={`px-5 py-2 text-right tabular-nums font-bold ${data.balance.total === 0 ? "text-secondary" : "text-red-700"}`}>{n(data.balance.total)}</td>
              </tr>
            </tfoot>
          </table>
          <p className="px-5 text-xs text-primary/70">{t("minus")}</p>
          {data.balance.waiting.coins > 0 && <p className="px-5 mt-2 text-xs text-primary/70">{t("waiting", data.balance.waiting)}</p>}
        </div>
      )}
    </section>
  );
}
