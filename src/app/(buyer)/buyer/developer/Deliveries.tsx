"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import axios from "axios";
import { useLocale, useTranslations } from "next-intl";
import toast from "react-hot-toast";
import type { Locale } from "@/i18n/config";
import { formatDateTime } from "@/lib/format";
import { RETRIES } from "@/lib/outbox-retries";
import { useApiError } from "@/lib/use-api-error";
import { DELIVERIES, ENDPOINTS, eventKey, loadDeliveries, loadEndpoints, useOutcome, useStatusCode, type Delivery } from "./data";
import { Card, quietLook } from "./parts";

const COLORS: Record<Delivery["status"], string> = {
  pending: "bg-yellow-100 text-yellow-800",
  delivered: "bg-green-100 text-green-800",
  failed: "bg-red-100 text-red-800",
};

export default function Deliveries() {
  const t = useTranslations("buyerDeveloper");
  const tc = useTranslations("common");
  const locale = useLocale() as Locale;
  const code = useStatusCode();
  const errorText = useApiError();
  const sayOutcome = useOutcome();
  const qc = useQueryClient();
  const { data, isPending, error } = useQuery({ queryKey: DELIVERIES, queryFn: loadDeliveries });
  const { data: endpoints = [] } = useQuery({ queryKey: ENDPOINTS, queryFn: loadEndpoints });
  const urls = new Map(endpoints.map((e) => [e._id, e.url]));

  const again = useMutation({
    mutationFn: (id: string) => axios.post(`/api/v1/webhook-deliveries/${id}/redeliver`).then((r) => r.data),
    onSuccess: sayOutcome,
    onError: (err) => toast.error(errorText(err)),
    onSettled: () => qc.invalidateQueries({ queryKey: DELIVERIES }),
  });

  return (
    <Card title={t("log.title")} body={t("log.body", { tries: RETRIES.webhook.attempts })}>
      {isPending ? (
        <p className="text-sm text-primary/70">{tc("loading")}</p>
      ) : error ? (
        <p className="text-sm text-red-700">{errorText(error)}</p>
      ) : data.length === 0 ? (
        <p className="text-sm text-primary/70">{t("log.none")}</p>
      ) : (
        <ul className="divide-y divide-primary/5">
          {data.map((d) => {
            const url = urls.get(d.endpointId);
            return (
              <li key={d._id} className="py-3 flex flex-wrap items-start justify-between gap-3 text-sm">
                <div className="min-w-0 space-y-1">
                  <p className="font-semibold text-primary">
                    {t(`events.${eventKey(d.event)}`)}{" "}
                    <span className={`ml-1 inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold ${COLORS[d.status]}`}>{t(`log.status.${d.status}`)}</span>
                  </p>
                  {url ? <p lang="en" className="text-primary/70 break-all">{url}</p> : <p className="text-primary/70">{t("log.gone")}</p>}
                  {d.status === "failed" && <p className="text-red-700">{d.lastStatus ? t("log.refused", { code: code(d.lastStatus) }) : t("log.noAnswer")}</p>}
                  {d.status === "failed" && !d.lastStatus && <p lang="en" className="font-mono text-xs text-primary/70 break-words">{d.lastError}</p>}
                  <p className="text-xs text-primary/70">
                    {formatDateTime(d.createdAt, locale)} · {t("log.tries", { count: d.attempts })}
                  </p>
                </div>
                {url && d.status !== "pending" && (
                  <button type="button" onClick={() => again.mutate(d._id)} disabled={again.isPending} aria-label={t("log.againNamed", { event: t(`events.${eventKey(d.event)}`), when: formatDateTime(d.createdAt, locale) })} className={quietLook}>
                    {again.isPending && again.variables === d._id ? t("sending") : t("log.again")}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
