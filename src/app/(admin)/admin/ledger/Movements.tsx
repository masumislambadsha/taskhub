"use client";

import { useState } from "react";
import axios from "axios";
import Link from "next/link";
import { useInfiniteQuery } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import Badge from "@/components/ui/Badge";
import { useReadOnly } from "@/hooks/useReadOnly";
import type { Locale } from "@/i18n/config";
import { coinReference } from "@/lib/coin-reference";
import { formatDateTime, formatNumber } from "@/lib/format";
import type { JournalItem } from "@/lib/ledger/books";
import { useApiError } from "@/lib/use-api-error";
import AdjustBalance from "./AdjustBalance";
import { ledgerHref, type LedgerSearch } from "./search";
import { useAccountName } from "./useAccountName";

export interface LedgerUser {
  _id: string;
  name: string;
  email: string;
  role: string;
  status: string;
  coins: number;
}

interface Page {
  items: JournalItem[];
  nextCursor: string | null;
  account: { id: string; name: string | null } | null;
  user: LedgerUser | null;
}

/** The movements that match the search, newest first, and above them the user they belong to. */
export default function Movements({ search }: { search: LedgerSearch }) {
  const t = useTranslations("adminLedger");
  const kindName = useTranslations("coinActivity.types");
  const tc = useTranslations("coinActivity");
  const accountName = useAccountName();
  const errorText = useApiError();
  const locale = useLocale() as Locale;
  const { data, error, hasNextPage, fetchNextPage, isFetchingNextPage } = useInfiniteQuery({
    queryKey: ["admin-ledger", "transactions", search],
    queryFn: ({ pageParam }) => axios.get<Page>("/api/v1/admin/ledger/transactions", { params: { ...search, cursor: pageParam } }).then((r) => r.data),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    retry: false,
  });
  const items = data?.pages.flatMap((page) => page.items) ?? [];
  const { account, user } = data?.pages[0] ?? {};

  return (
    <>
      {user && <UserCard user={user} />}
      <section className="bg-white rounded-xl border border-primary/5 shadow-sm">
        <h2 className="font-headline text-lg font-bold text-primary px-5 pt-5 pb-3 break-words">
          {account ? t("list.of", { name: accountName(account.id, account.name) }) : t("list.title")}
        </h2>
        {items.length === 0 ? (
          <p className={`px-5 pb-5 text-sm ${error ? "text-red-600" : "text-primary/70"}`}>{error ? errorText(error) : data ? t("list.empty") : t("loading")}</p>
        ) : (
          <ol className="divide-y divide-primary/5 border-t border-primary/5">
            {items.map((item) => {
              const reference = coinReference(item, tc);
              return (
                <li key={item.id} data-testid="ledger-movement" className="px-5 py-3 grid gap-x-6 gap-y-2 md:grid-cols-[1fr_1.4fr]">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-primary">{kindName(item.type)}</p>
                    <p className="text-xs text-primary/70">
                      {formatDateTime(item.createdAt, locale)}
                      {reference && ` · ${reference}`}
                    </p>
                    {item.by && <p className="text-xs text-primary/70">{t("list.by", { name: item.by.name ?? t("accounts.removedUser") })}</p>}
                    {item.note && <p className="text-xs text-primary/70 break-words">{item.note}</p>}
                  </div>
                  <ul className="space-y-1 min-w-0">
                    {item.entries.map((entry) => (
                      <li key={entry.accountId} className="flex items-baseline justify-between gap-4 text-sm">
                        <Link href={ledgerHref({ account: entry.accountId })} className="min-w-0 break-words text-primary/80 underline decoration-primary/20 underline-offset-2 hover:text-secondary">
                          {accountName(entry.accountId, entry.name)}
                        </Link>
                        <span className={`shrink-0 tabular-nums font-semibold ${entry.amount > 0 ? "text-secondary" : "text-red-700"}`}>
                          {formatNumber(entry.amount, locale, { signDisplay: "always" })}
                        </span>
                      </li>
                    ))}
                  </ul>
                </li>
              );
            })}
          </ol>
        )}
        {hasNextPage && (
          <div className="p-4 border-t border-primary/5 text-center">
            {error && <p className="text-sm text-red-600 mb-2">{errorText(error)}</p>}
            <button onClick={() => fetchNextPage()} disabled={isFetchingNextPage} className="px-5 py-2 rounded-lg border border-primary/20 text-sm font-semibold text-primary hover:border-secondary disabled:opacity-50">
              {isFetchingNextPage ? t("loading") : t("list.older")}
            </button>
          </div>
        )}
      </section>
    </>
  );
}

function UserCard({ user }: { user: LedgerUser }) {
  const t = useTranslations("adminLedger.user");
  const locale = useLocale() as Locale;
  const { readOnly, readOnlyTitle, userId } = useReadOnly();
  const [open, setOpen] = useState(false);
  return (
    <section className="bg-white rounded-xl border border-primary/5 shadow-sm p-5">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div className="min-w-0">
          <p className="font-bold text-primary break-words">{user.name}</p>
          <p className="text-xs text-primary/70 break-all">{user.email}</p>
          <div className="flex gap-2 mt-2">
            <Badge status={user.role} />
            <Badge status={user.status} />
          </div>
        </div>
        <div className="space-y-2 sm:text-right">
          <p data-testid="ledger-balance" className="font-headline text-xl font-bold text-primary">
            {t("balance", { coins: formatNumber(user.coins, locale) })}
          </p>
          {user._id === userId ? (
            <p className="text-xs text-primary/70">{t("own")}</p>
          ) : (
            <button
              onClick={() => setOpen(!open)}
              aria-expanded={open}
              disabled={readOnly}
              title={readOnlyTitle}
              className="px-4 py-2 rounded-lg border border-primary/20 text-sm font-semibold text-primary hover:border-secondary disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {t("change")}
            </button>
          )}
        </div>
      </div>
      {open && <AdjustBalance user={user} onDone={() => setOpen(false)} />}
    </section>
  );
}
