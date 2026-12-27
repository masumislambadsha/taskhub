"use client";

import { useInfiniteQuery } from "@tanstack/react-query";
import axios from "axios";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { coinReference } from "@/lib/coin-reference";
import { formatDate, formatNumber } from "@/lib/format";
import type { WalletItem, WalletPage } from "@/lib/ledger/history";
import type { Locale } from "@/i18n/config";

/** A few at first, so that the page stays short; more at a time for somebody who asks for them. */
const FIRST = 8;
const MORE = 20;

/** The page that tells more about a movement; none for a task that was deleted. */
function hrefOf(item: WalletItem, role: "worker" | "buyer"): string | null {
  if (role === "worker") return item.withdrawalId ? "/worker/withdrawals" : item.taskTitle ? "/worker/submissions" : null;
  return item.paymentId ? "/buyer/payments" : item.taskTitle ? `/buyer/tasks/${item.taskId}` : null;
}

/** The signed-in user's coin movements, from the ledger: the latest ones, and older ones on request. */
export default function RecentCoinActivity({ role }: { role: "worker" | "buyer" }) {
  const t = useTranslations("coinActivity");
  const locale = useLocale() as Locale;
  const { data, isError, hasNextPage, fetchNextPage, isFetchingNextPage } = useInfiniteQuery({
    queryKey: ["wallet-transactions"],
    queryFn: ({ pageParam: cursor }) =>
      axios.get<WalletPage>("/api/v1/wallet/transactions", { params: { limit: cursor ? MORE : FIRST, cursor } }).then((r) => r.data),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
  const items = data?.pages.flatMap((page) => page.items) ?? [];

  return (
    <div>
      <h2 className="font-headline text-xl font-bold text-primary">
        {t("title")}
      </h2>
      <div className="bg-white rounded-xl border border-primary/5 shadow-sm mt-3 divide-y divide-primary/5">
        {items.length === 0 ? (
          <p className="p-5 text-sm text-primary/70">{isError ? t("error") : data ? t("none") : t("loading")}</p>
        ) : (
          items.map((item) => {
            const reference = item.taskTitle ?? coinReference(item, t);
            const href = hrefOf(item, role);
            const positive = item.amount > 0;
            return (
              <div
                key={item.id}
                data-testid="coin-movement"
                className="flex items-center justify-between gap-3 px-4 py-3 sm:px-5"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-primary truncate">
                    {t.has(`types.${item.type}`) ? t(`types.${item.type}`) : t("types.other")}
                  </p>
                  <p className="text-xs text-primary/70 break-words">
                    {formatDate(item.createdAt, locale)}
                    {reference && " · "}
                    {reference && href ? (
                      <Link href={href} className="underline underline-offset-2 hover:text-secondary">
                        {reference}
                      </Link>
                    ) : (
                      reference
                    )}
                  </p>
                  {item.reason && <p className="text-xs text-primary/70 break-words">{t("reason", { reason: item.reason })}</p>}
                </div>
                <span
                  className={`shrink-0 font-bold font-headline text-sm ${positive ? "text-secondary" : "text-red-700"}`}
                >
                  {positive ? "+" : ""}
                  {formatNumber(item.amount, locale)} {t("coins")}
                </span>
              </div>
            );
          })
        )}
        {hasNextPage && (
          <div className="p-3 text-center">
            {isError && <p className="text-sm text-red-700 mb-2">{t("error")}</p>}
            <button
              onClick={() => fetchNextPage()}
              disabled={isFetchingNextPage}
              className="px-5 py-2 rounded-lg border border-primary/20 text-sm font-semibold text-primary hover:border-secondary disabled:opacity-50"
            >
              {isFetchingNextPage ? t("loading") : t("showMore")}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
