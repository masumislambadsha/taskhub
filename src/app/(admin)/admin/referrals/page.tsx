"use client";

import { useState } from "react";
import axios from "axios";
import Link from "next/link";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { MdChevronLeft, MdChevronRight } from "react-icons/md";
import Badge from "@/components/ui/Badge";
import type { Locale } from "@/i18n/config";
import { formatDate, formatNumber } from "@/lib/format";
import type { ReferralReport, ReferralRow } from "@/lib/referral-report";
import { useApiError } from "@/lib/use-api-error";

type Report = ReferralReport & { items: ReferralRow[]; page: number; pages: number };

const STATUSES = ["pending", "qualified", "paid", "blocked"] as const;

/** The referral programme: what it costs, why rewards were blocked, and who invited whom. */
export default function AdminReferralsPage() {
  const t = useTranslations("adminReferrals");
  const statusName = useTranslations("status");
  const errorText = useApiError();
  const locale = useLocale() as Locale;
  const n = (v: number) => formatNumber(v, locale);
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const { data, error } = useQuery({
    queryKey: ["admin-referrals", status, page],
    queryFn: () => axios.get<Report>("/api/v1/admin/referrals", { params: { status, page } }).then((r) => r.data),
    placeholderData: keepPreviousData,
    retry: false,
  });

  if (error) return <p className="text-sm text-red-600">{errorText(error)}</p>;
  if (!data) return <p className="text-sm text-primary/70">{t("loading")}</p>;

  const { byStatus, blocked, coins, rules, items, pages } = data;
  const all = STATUSES.reduce((sum, s) => sum + (byStatus[s] ?? 0), 0);
  const reasonText = (code: string) => (t.has(`reasons.${code}`) ? t(`reasons.${code}`) : <span lang="en">{code}</span>);

  /** What happens next, or what happened. */
  function detail(r: ReferralRow) {
    if (r.status === "blocked") return reasonText(r.blockReason ?? "unknown");
    if (r.status === "paid") return t("list.paid", { date: formatDate(r.paidAt!, locale) });
    if (r.status === "qualified") return t("list.qualified", { date: formatDate(r.payableAt!, locale) });
    return r.referredRole === "worker" ? t("list.pendingWorker", { approvals: n(rules.workerApprovals) }) : t("list.pendingBuyer");
  }

  const person = (p: ReferralRow["referrer"]) =>
    function Person(name: React.ReactNode) {
      return p.name === null ? (
        name
      ) : (
        <Link href={`/admin/ledger?account=user%3A${p.id}`} className="font-semibold underline decoration-primary/20 underline-offset-2 hover:text-secondary">
          {name}
        </Link>
      );
    };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-headline text-2xl font-bold text-primary">{t("title")}</h1>
        <p className="text-primary/70 text-sm mt-1">{t("subtitle")}</p>
      </div>

      <dl className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          [t("tiles.invited"), all],
          [t("tiles.paid"), coins.paid],
          [t("tiles.month"), coins.paidThisMonth],
          [t("tiles.onHold"), coins.onHold],
        ].map(([label, value]) => (
          <div key={label} className="bg-white rounded-xl border border-primary/5 shadow-sm p-4 flex flex-col-reverse justify-end">
            <dd className="text-xl font-bold text-primary">{n(value as number)}</dd>
            <dt className="text-xs text-primary/70">{label}</dt>
          </div>
        ))}
      </dl>

      <div className="grid gap-6 items-start xl:grid-cols-[22rem_1fr]">
        <section className="bg-white rounded-xl border border-primary/5 shadow-sm p-5 space-y-3">
          <h2 className="font-headline text-lg font-bold text-primary">{t("reasons.title")}</h2>
          {blocked.length === 0 ? (
            <p className="text-sm text-primary/70">{t("reasons.none")}</p>
          ) : (
            <ul className="divide-y divide-primary/5">
              {blocked.map((b) => (
                <li key={b.reason} className="flex justify-between gap-4 py-2 text-sm text-primary/80">
                  <span>{reasonText(b.reason)}</span>
                  <span className="tabular-nums font-semibold text-primary">{n(b.count)}</span>
                </li>
              ))}
            </ul>
          )}
          <p className="text-xs text-primary/70">
            {t("rules", { coins: n(rules.rewardCoins), approvals: n(rules.workerApprovals), days: n(rules.holdDays), cap: n(rules.monthlyCap) })}
          </p>
        </section>

        <section className="bg-white rounded-xl border border-primary/5 shadow-sm min-w-0">
          <div className="flex items-center justify-between gap-3 flex-wrap p-5">
            <h2 className="font-headline text-lg font-bold text-primary">{t("list.title")}</h2>
            <label className="flex items-center gap-2 text-xs text-primary/70">
              {t("list.filter")}
              <select
                value={status}
                onChange={(e) => {
                  setStatus(e.target.value);
                  setPage(1);
                }}
                className="px-3 py-2 rounded-lg border border-primary/20 bg-white text-sm text-primary"
              >
                <option value="">{t("list.option", { status: statusName("all"), count: n(all) })}</option>
                {STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {t("list.option", { status: statusName(s), count: n(byStatus[s] ?? 0) })}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {items.length === 0 ? (
            <p className="px-5 pb-5 text-sm text-primary/70">{t("list.empty")}</p>
          ) : (
            <ul className="divide-y divide-primary/5 border-t border-primary/5">
              {items.map((r) => (
                <li key={r.id} data-testid="referral" className="flex items-start justify-between gap-4 px-5 py-3">
                  <div className="min-w-0">
                    <p className="text-sm text-primary break-words">
                      {t.rich("list.invited", {
                        referrer: r.referrer.name ?? t("list.removed"),
                        referred: r.referred.name ?? t("list.removed"),
                        from: person(r.referrer),
                        to: person(r.referred),
                      })}
                    </p>
                    <p className="text-xs text-primary/70 mt-0.5">
                      {statusName(r.referredRole)} · {formatDate(r.invitedAt, locale)} · {detail(r)}
                    </p>
                  </div>
                  <Badge status={r.status} className="shrink-0" />
                </li>
              ))}
            </ul>
          )}
          {pages > 1 && (
            <div className="flex items-center gap-3 justify-end p-4 border-t border-primary/5 text-sm text-primary">
              <button onClick={() => setPage(page - 1)} disabled={page === 1} aria-label={t("list.prev")} className="p-2 rounded-lg border border-primary/20 disabled:opacity-40">
                <MdChevronLeft />
              </button>
              <span>{t("list.pageOf", { page: n(page), pages: n(pages) })}</span>
              <button onClick={() => setPage(page + 1)} disabled={page === pages} aria-label={t("list.next")} className="p-2 rounded-lg border border-primary/20 disabled:opacity-40">
                <MdChevronRight />
              </button>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
