"use client";

import ScrollArea from "@/components/ui/ScrollArea";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import axios from "axios";
import toast from "react-hot-toast";
import { MdChevronLeft, MdChevronRight, MdReplay } from "react-icons/md";
import { useLocale, useTranslations } from "next-intl";
import { useApiError } from "@/lib/use-api-error";
import { formatDateTime, formatNumber } from "@/lib/format";
import type { Locale } from "@/i18n/config";
import { useReadOnly } from "@/hooks/useReadOnly";

interface PaymentEventRow {
  _id: string;
  provider: string;
  eventId: string;
  type: string;
  paymentId?: string;
  deliveries: number;
  receivedAt: string;
  outcome?: string;
  ok?: boolean;
  replays: number;
}

const PROVIDER_NAMES: Record<string, string> = { stripe: "Stripe", bkash: "bKash", sslcommerz: "SSLCommerz" };

export default function AdminPaymentEventsPage() {
  const t = useTranslations("adminPaymentEvents");
  const errorText = useApiError();
  const locale = useLocale() as Locale;
  const n = (v: number) => formatNumber(v, locale);
  const [page, setPage] = useState(1);
  const [provider, setProvider] = useState("");
  const [onlyFailed, setOnlyFailed] = useState(false);
  const qc = useQueryClient();
  const { readOnly, readOnlyTitle } = useReadOnly();

  const { data, isLoading } = useQuery({
    queryKey: ["admin-payment-events", page, provider, onlyFailed],
    queryFn: () =>
      axios
        .get("/api/v1/admin/payment-events", {
          params: { page, provider, ok: onlyFailed ? "false" : undefined },
        })
        .then((r) => r.data),
  });

  const replay = useMutation({
    mutationFn: (id: string) =>
      axios
        .post(`/api/v1/admin/payment-events/${id}/replay`)
        .then((r) => r.data),
    onSuccess: (result: { outcome: string }) => {
      toast.success(t("replayed", { outcome: result.outcome }));
      qc.invalidateQueries({ queryKey: ["admin-payment-events"] });
      qc.invalidateQueries({ queryKey: ["admin-payments"] });
    },
    onError: (err) => toast.error(errorText(err)),
  });

  const events: PaymentEventRow[] = data?.events ?? [];
  const pages: number = data?.pages ?? 1;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-headline text-2xl font-bold text-primary">
          {t("title")}
        </h1>
        <p className="text-primary/70 text-sm mt-1">{t("subtitle")}</p>
      </div>

      <div className="flex gap-3 flex-wrap items-center">
        <select
          aria-label={t("colProvider")}
          value={provider}
          onChange={(e) => {
            setProvider(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 rounded-lg border border-primary/20 bg-white text-sm text-primary"
        >
          <option value="">{t("allProviders")}</option>
          <option value="stripe">Stripe</option>
          <option value="bkash">bKash</option>
          <option value="sslcommerz">SSLCommerz</option>
        </select>
        <label className="flex items-center gap-2 text-sm text-primary">
          <input
            type="checkbox"
            checked={onlyFailed}
            onChange={(e) => {
              setOnlyFailed(e.target.checked);
              setPage(1);
            }}
          />
          {t("onlyFailed")}
        </label>
      </div>

      <ScrollArea label={t("title")} className="bg-white rounded-xl border border-primary/5 shadow-sm">
        {isLoading ? (
          <p className="p-6 text-sm text-primary/70">{t("loading")}</p>
        ) : events.length === 0 ? (
          <p className="p-6 text-sm text-primary/70">{t("empty")}</p>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-primary/70 border-b border-primary/5">
                <th className="px-4 py-3">{t("colReceived")}</th>
                <th className="px-4 py-3">{t("colProvider")}</th>
                <th className="px-4 py-3">{t("colType")}</th>
                <th className="px-4 py-3">{t("colOutcome")}</th>
                <th className="px-4 py-3">{t("colDeliveries")}</th>
                <th className="px-4 py-3">{t("colReplays")}</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody>
              {events.map((e) => (
                <tr key={e._id} className="border-b border-primary/5 last:border-0">
                  <td className="px-4 py-3 whitespace-nowrap">
                    {formatDateTime(e.receivedAt, locale)}
                  </td>
                  <td className="px-4 py-3">{PROVIDER_NAMES[e.provider] ?? e.provider}</td>
                  <td className="px-4 py-3" title={e.eventId}>
                    {e.type}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={
                        e.ok
                          ? "text-green-700"
                          : e.outcome
                            ? "text-red-600"
                            : "text-primary/70"
                      }
                    >
                      {e.outcome ?? t("pending")}
                    </span>
                  </td>
                  <td className="px-4 py-3">{n(e.deliveries)}</td>
                  <td className="px-4 py-3">{n(e.replays)}</td>
                  <td className="px-4 py-3 text-right">
                    <button
                      onClick={() => replay.mutate(e._id)}
                      disabled={readOnly || replay.isPending}
                      title={readOnly ? readOnlyTitle : t("replayTitle")}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-primary/20 text-primary hover:border-secondary disabled:opacity-50"
                    >
                      <MdReplay /> {t("replay")}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </ScrollArea>

      {pages > 1 && (
        <div className="flex items-center gap-3 justify-end text-sm text-primary">
          <button
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page === 1}
            className="p-2 rounded-lg border border-primary/20 disabled:opacity-40"
            aria-label={t("prev")}
          >
            <MdChevronLeft />
          </button>
          <span>
            {t("pageOf", { page: n(page), pages: n(pages) })}
          </span>
          <button
            onClick={() => setPage((p) => Math.min(pages, p + 1))}
            disabled={page === pages}
            className="p-2 rounded-lg border border-primary/20 disabled:opacity-40"
            aria-label={t("next")}
          >
            <MdChevronRight />
          </button>
        </div>
      )}
    </div>
  );
}
