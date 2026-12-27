"use client";
import { MdAdd, MdGroup, MdToll } from 'react-icons/md';

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import axios from "axios";
import { isFinished } from "@/lib/task-state";
import { ITask } from "@/types";
import Badge from "@/components/ui/Badge";
import EmptyState from "@/components/shared/EmptyState";
import { useLocale, useTranslations } from "next-intl";
import { formatDate, formatNumber } from "@/lib/format";
import type { Locale } from "@/i18n/config";
import { useApiError } from "@/lib/use-api-error";
import Link from "next/link";
import toast from "react-hot-toast";
import CountUp from "@/components/ui/CountUp";
import Swal from "sweetalert2";
import { SkeletonTable } from "@/components/ui/Skeleton";

const dangerTheme = {
  confirmButtonColor: "#dc2626",
  cancelButtonColor: "#004030",
};

export default function BuyerTasksPage() {
  const tt = useTranslations("buyerTasks");
  const locale = useLocale() as Locale;
  const errorText = useApiError();
  const [page, setPage] = useState(1);
  const qc = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ["buyer-tasks", page],
    queryFn: () =>
      axios
        .get("/api/v1/tasks", { params: { page, limit: 10, buyerOnly: true } })
        .then((r) => r.data),
  });

  const tasks: ITask[] = data?.tasks ?? [];
  const pages: number = data?.pages ?? 1;

  const deleteMutation = useMutation({
    mutationFn: (id: string) => axios.delete(`/api/v1/tasks/${id}`),
    onSuccess: () => {
      toast.success(tt("deleted"));
      qc.invalidateQueries({ queryKey: ["buyer-tasks"] });
    },
    onError: (err) => toast.error(errorText(err)),
  });

  const handleDelete = async (t: ITask) => {
    const result = await Swal.fire({
      title: tt("deleteTitle"),
      text: tt("deleteText", { title: t.title }),
      icon: "warning",
      showCancelButton: true,
      confirmButtonText: tt("deleteYes"),
      cancelButtonText: tt("cancel"),
      ...dangerTheme,
    });
    if (result.isConfirmed) deleteMutation.mutate(t._id);
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="font-headline text-2xl font-bold text-primary">
            {tt("title")}
          </h1>
          <p className="text-primary/70 text-sm mt-1">
            {tt("subtitle")}
          </p>
        </div>
        <Link href="/buyer/tasks/bulk" className="text-sm font-semibold text-secondary hover:underline shrink-0 mr-2">
          {tt("bulk")}
        </Link>
        <Link
          href="/buyer/tasks/new"
          className="flex items-center gap-2 bg-primary text-white px-4 py-2.5 rounded-lg text-sm font-semibold hover:bg-primary/90 transition-colors shrink-0"
        >
          <MdAdd className="text-sm" />
          <span className="hidden sm:inline">{tt("newTask")}</span>
          <span className="sm:hidden">{tt("new")}</span>
        </Link>
      </div>

      {isLoading ? (
        <SkeletonTable
          rows={5}
          cols={6}
          headers={[tt("colTitle"), tt("colStatus"), tt("colWorkers"), tt("colPayout"), tt("colDeadline"), tt("colActions")]}
        />
      ) : tasks.length === 0 ? (
        <EmptyState
          icon="task"
          title={tt("emptyTitle")}
          description={tt("emptyBody")}
          action={
            <Link
              href="/buyer/tasks/new"
              className="bg-primary text-white px-6 py-2.5 rounded-lg text-sm font-semibold"
            >
              {tt("post")}
            </Link>
          }
        />
      ) : (
        <>
          
          <div className="sm:hidden space-y-3">
            {tasks.map((t) => (
              <div
                key={t._id}
                className="bg-white rounded-xl border border-primary/5 shadow-sm p-4"
              >
                <div className="flex items-start justify-between gap-3 mb-3">
                  <Link
                    href={`/buyer/tasks/${t._id}`}
                    className="font-semibold text-primary text-sm leading-snug hover:text-secondary transition-colors"
                  >
                    {t.title}
                  </Link>
                  <Badge status={t.status} />
                </div>
                <div className="flex items-center justify-between text-xs text-primary/70 mb-3">
                  <span className="flex items-center gap-1">
                    <MdGroup className="text-xs" />
                    {tt("workersCount", { filled: formatNumber(t.filledWorkers, locale), required: formatNumber(t.requiredWorkers, locale) })}
                  </span>
                  <span>{formatDate(t.completionDate, locale)}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1 font-semibold text-secondary text-sm">
                    <MdToll className="text-xs text-amber-500" />
                    <CountUp value={t.payableAmount} />
                    <span className="text-xs font-normal text-primary/70">
                      {tt("coins")}
                    </span>
                  </span>
                  <div className="flex items-center gap-2">
                    {!isFinished(t) && (
                      <Link
                        href={`/buyer/tasks/${t._id}/edit`}
                        className="text-xs px-2.5 py-1 rounded-md bg-secondary/10 text-secondary font-semibold hover:bg-secondary/20 transition-colors"
                      >
                        {tt("edit")}
                      </Link>
                    )}
                    {(t.status === "open" || t.status === "blocked") && (
                      <button
                        onClick={() => handleDelete(t)}
                        className="text-xs px-2.5 py-1 rounded-md bg-red-50 text-red-700 font-semibold hover:bg-red-100 transition-colors"
                      >
                        {tt("delete")}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>

          
          <div className="hidden sm:block bg-white rounded-xl border border-primary/5 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-background border-b border-primary/5">
                  <tr>
                    {[tt("colTitle"), tt("colStatus"), tt("colWorkers"), tt("colPayout"), tt("colDeadline"), tt("colActions")].map((h) => (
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
                  {tasks.map((t) => (
                    <tr
                      key={t._id}
                      className="hover:bg-background/50 transition-colors"
                    >
                      <td className="px-6 py-4 font-medium text-primary max-w-xs truncate">
                        <Link
                          href={`/buyer/tasks/${t._id}`}
                          className="hover:text-secondary hover:underline transition-colors"
                        >
                          {t.title}
                        </Link>
                      </td>
                      <td className="px-6 py-4">
                        <Badge status={t.status} />
                      </td>
                      <td className="px-6 py-4 text-primary/70">
                        {formatNumber(t.filledWorkers, locale)}/{formatNumber(t.requiredWorkers, locale)}
                      </td>
                      <td className="px-6 py-4">
                        <span className="flex items-center gap-1 text-secondary font-semibold">
                          <MdToll className="text-xs text-amber-500" />
                          <CountUp value={t.payableAmount} />
                        </span>
                      </td>
                      <td className="px-6 py-4 text-primary/70">
                        {formatDate(t.completionDate, locale)}
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-2">
                          {!isFinished(t) && (
                            <Link
                              href={`/buyer/tasks/${t._id}/edit`}
                              className="text-xs px-2.5 py-1 rounded-md bg-secondary/10 text-secondary font-semibold hover:bg-secondary/20 transition-colors"
                            >
                              {tt("edit")}
                            </Link>
                          )}
                          {(t.status === "open" || t.status === "blocked") && (
                            <button
                              onClick={() => handleDelete(t)}
                              className="text-xs px-2.5 py-1 rounded-md bg-red-50 text-red-700 font-semibold hover:bg-red-100 transition-colors"
                            >
                              {tt("delete")}
                            </button>
                          )}
                        </div>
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
