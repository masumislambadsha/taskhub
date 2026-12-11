"use client";

import "@/app/heroui-components.css";
import { MdToll } from 'react-icons/md';

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import axios from "axios";
import { ISubmission } from "@/types";
import Badge from "@/components/ui/Badge";
import RejectionHold from "@/components/submissions/RejectionHold";
import EmptyState from "@/components/shared/EmptyState";
import { useLocale, useTranslations } from "next-intl";
import { formatDate, formatNumber } from "@/lib/format";
import type { Locale } from "@/i18n/config";
import Link from "next/link";
import CountUp from "@/components/ui/CountUp";
import { SkeletonTable } from "@/components/ui/Skeleton";
import { Button } from '@heroui/react';

export default function WorkerSubmissionsPage() {
  const t = useTranslations("workerSubmissions");
  const ts = useTranslations("status");
  const locale = useLocale() as Locale;
  const [status, setStatus] = useState("all");
  const [page, setPage] = useState(1);

  const { data, isLoading } = useQuery({
    queryKey: ["worker-submissions", status, page],
    queryFn: () =>
      axios
        .get("/api/v1/submissions", { params: { status, page } })
        .then((r) => r.data),
  });

  const submissions: ISubmission[] = data?.submissions ?? [];
  const pages: number = data?.pages ?? 1;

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

      <div className="flex gap-2 flex-wrap">
        {["all", "pending", "approved", "rejected"].map((s) => (
          <Button
            variant="outline"
            key={s}
            onClick={() => {
              setStatus(s);
              setPage(1);
            }}
            className={`h-10 rounded-lg px-4 justify-between font-medium shadow-sm capitalize transition-all ${
              status === s
                ? "bg-primary text-white border-primary"
                : "bg-white border-primary/10 text-primary/70 hover:border-primary/20"
            }`}
          >
            {ts(s)}
          </Button>
        ))}
      </div>

      {isLoading ? (
        <SkeletonTable
        rows={6}
          cols={5}
          headers={[t("task"), t("buyer"), t("payout"), t("status"), t("date")]}
        />
      ) : submissions.length === 0 ? (
        <EmptyState
          icon="assignment"
          title={t("emptyTitle")}
          description={t("emptyBody")}
          action={
            <Link
              href="/worker/tasks"
              className="bg-primary text-white px-6 py-2.5 rounded-lg text-sm font-semibold"
            >
              {t("browse")}
            </Link>
          }
        />
      ) : (
        <>
          
          <div className="sm:hidden space-y-3">
            {submissions.map((s) => (
              <div
                key={s._id}
                className="bg-white rounded-xl border border-primary/5 shadow-sm p-4"
              >
                <div className="flex items-start justify-between gap-3 mb-3">
                  <p className="font-semibold text-primary text-sm leading-snug">
                    {s.taskTitle}
                  </p>
                  <div className="flex flex-col items-end gap-1">
                    <Badge status={s.status} />
                    {s.decidedBy === "system" && (
                      <span className="text-[10px] text-primary/70">{t("approvedAuto")}</span>
                    )}
                    <RejectionHold submission={s} />
                  </div>
                </div>
                <div className="flex items-center justify-between text-xs text-primary/70">
                  <span>{s.taskBuyerName}</span>
                  <span>{formatDate(s.createdAt, locale)}</span>
                </div>
                <div className="mt-2 flex items-center gap-1 font-semibold text-secondary text-sm">
                  <MdToll className="text-xs text-amber-500" />
                  <CountUp value={s.payableAmount} />
                  <span className="text-xs font-normal text-primary/70 ml-0.5">
                    {t("coins")}
                  </span>
                </div>
              </div>
            ))}
          </div>

          
          <div className="hidden sm:block bg-white rounded-xl border border-primary/5 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-background border-b border-primary/5">
                  <tr>
                    {[t("task"), t("buyer"), t("payout"), t("status"), t("date")].map((h) => (
                      <th
                        key={h}
                        className="text-left px-6 py-3 text-xs font-bold uppercase tracking-wider text-primary/70"
                      >
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-primary/5">
                  {submissions.map((s) => (
                    <tr
                      key={s._id}
                      className="hover:bg-background/50 transition-colors"
                    >
                      <td className="px-6 py-4 font-medium text-primary max-w-xs truncate">
                        {s.taskTitle}
                      </td>
                      <td className="px-6 py-4 text-primary/70">
                        {s.taskBuyerName}
                      </td>
                      <td className="px-6 py-4">
                        <span className="flex items-center gap-1 font-semibold text-secondary">
                          <MdToll className="text-xs text-amber-500" />
                          <CountUp value={s.payableAmount} />
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        <Badge status={s.status} />
                        {s.decidedBy === "system" && (
                          <p className="mt-1 text-[11px] text-primary/70">{t("approvedAuto")}</p>
                        )}
                        <RejectionHold submission={s} />
                      </td>
                      <td className="px-6 py-4 text-primary/70">
                        {formatDate(s.createdAt, locale)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {pages > 1 && (
        <div className="flex justify-center gap-2">
          {Array.from({ length: pages }, (_, i) => i + 1).map((p) => (
            <button
              key={p}
              onClick={() => setPage(p)}
              className={`w-9 h-9 rounded-lg text-sm font-semibold transition-colors ${page === p ? "bg-primary text-white" : "bg-white border border-primary/10 text-primary hover:border-secondary"}`}
            >
              {formatNumber(p, locale)}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
