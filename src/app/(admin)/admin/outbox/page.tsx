"use client";

import ScrollArea from "@/components/ui/ScrollArea";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import axios from "axios";
import toast from "react-hot-toast";
import { MdReplay } from "react-icons/md";
import { useLocale, useTranslations } from "next-intl";
import { useApiError } from "@/lib/use-api-error";
import { formatDateTime, formatNumber } from "@/lib/format";
import { RETRIES } from "@/lib/outbox-retries";
import type { Locale } from "@/i18n/config";

interface Row {
  _id: string;
  type: string;
  status: "pending" | "sent" | "failed";
  attempts: number;
  nextAttemptAt: string;
  lastError?: string;
  createdAt: string;
  payload: { message?: string; subject?: string; url?: string };
}

export default function AdminOutboxPage() {
  const t = useTranslations("adminOutbox");
  const errorText = useApiError();
  const locale = useLocale() as Locale;
  const n = (v: number) => formatNumber(v, locale);
  const [status, setStatus] = useState("");
  const qc = useQueryClient();
  const { data, isLoading, error } = useQuery({
    queryKey: ["admin-outbox", status],
    queryFn: () => axios.get("/api/v1/admin/outbox", { params: { status: status || undefined } }).then((r) => r.data),
    retry: false,
  });
  const retry = useMutation({
    mutationFn: (id: string) => axios.post(`/api/v1/admin/outbox/${id}/retry`),
    onSuccess: () => {
      toast.success(t("queued"));
      qc.invalidateQueries({ queryKey: ["admin-outbox"] });
    },
    onError: (err) => toast.error(errorText(err)),
  });

  const rows: Row[] = data?.rows ?? [];
  const counts: Record<string, number> = data?.counts ?? {};

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-headline text-2xl font-bold text-primary">{t("title")}</h1>
        <p className="text-primary/70 text-sm mt-1">
          {t("subtitle", { tries: RETRIES.notification.attempts, webhookTries: RETRIES.webhook.attempts })}
        </p>
      </div>

      <div className="flex gap-3 flex-wrap items-center text-sm">
        <select
          aria-label={t("colStatus")}
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className="px-3 py-2 rounded-lg border border-primary/20 bg-white text-primary"
        >
          <option value="">{t("filterAll")}</option>
          <option value="failed">{t("state.failed")}</option>
          <option value="pending">{t("state.pending")}</option>
          <option value="sent">{t("state.sent")}</option>
        </select>
        <span className="text-primary/70">
          {t("counts", { failed: n(counts.failed ?? 0), pending: n(counts.pending ?? 0), sent: n(counts.sent ?? 0) })}
        </span>
      </div>

      <ScrollArea label={t("title")} className="bg-white rounded-xl border border-primary/5 shadow-sm">
        {error ? (
          <p className="p-6 text-sm text-red-600">{errorText(error)}</p>
        ) : isLoading ? (
          <p className="p-6 text-sm text-primary/70">{t("loading")}</p>
        ) : rows.length === 0 ? (
          <p className="p-6 text-sm text-primary/70">{t("empty")}</p>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-primary/70 border-b border-primary/5">
                <th className="px-4 py-3">{t("colQueued")}</th>
                <th className="px-4 py-3">{t("colType")}</th>
                <th className="px-4 py-3">{t("colWhat")}</th>
                <th className="px-4 py-3">{t("colStatus")}</th>
                <th className="px-4 py-3">{t("colAttempts")}</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r._id} className="border-b border-primary/5 last:border-0 align-top">
                  <td className="px-4 py-3 whitespace-nowrap">{formatDateTime(r.createdAt, locale)}</td>
                  <td className="px-4 py-3">{r.type}</td>
                  <td className="px-4 py-3 max-w-xs">
                    <div className="truncate" title={r.payload.message ?? r.payload.subject ?? r.payload.url}>
                      {r.payload.message ?? r.payload.subject ?? r.payload.url}
                    </div>
                    {r.lastError && <div className="text-xs text-red-600">{r.lastError}</div>}
                  </td>
                  <td className="px-4 py-3">{t(`state.${r.status}`)}</td>
                  <td className="px-4 py-3">{n(r.attempts)}</td>
                  <td className="px-4 py-3 text-right">
                    {r.status === "failed" && (
                      <button
                        onClick={() => retry.mutate(r._id)}
                        disabled={retry.isPending}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-primary/20 text-primary hover:border-secondary disabled:opacity-50"
                      >
                        <MdReplay /> {t("retry")}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </ScrollArea>
    </div>
  );
}
