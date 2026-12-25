"use client";

import { useState } from "react";
import axios from "axios";
import Swal from "sweetalert2";
import toast from "react-hot-toast";
import { useLocale, useTranslations } from "next-intl";
import { formatDateTime, formatNumber } from "@/lib/format";
import type { Locale } from "@/i18n/config";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useApiError } from "@/lib/use-api-error";

interface Row {
  _id: string;
  status: string;
  openedBy?: "worker" | "system";
  workerStatement: string;
  workerStatementAt?: string;
  workerEvidence: string[];
  buyerStatement?: string;
  adminNote?: string;
  createdAt: string;
  submission: { taskTitle: string; payableAmount: number; rejectionReason?: string } | null;
}

const REPLY_MS = 48 * 3600 * 1000;

export default function BuyerDisputesPage() {
  const t = useTranslations("buyerDisputes");
  const locale = useLocale() as Locale;
  const errorText = useApiError();
  const qc = useQueryClient();
  // Read once per visit; it only decides whether the 48-hour reply window is still open.
  const [now] = useState(() => Date.now());
  const { data, isLoading } = useQuery({
    queryKey: ["buyer-disputes"],
    queryFn: () => axios.get("/api/v1/disputes").then((r) => r.data),
  });
  const reply = useMutation({
    mutationFn: (v: { id: string; statement: string }) =>
      axios.post(`/api/v1/disputes/${v.id}/buyer-statement`, { statement: v.statement }),
    onSuccess: () => {
      toast.success(t("replyAdded"));
      qc.invalidateQueries({ queryKey: ["buyer-disputes"] });
    },
    onError: (err) => toast.error(errorText(err)),
  });

  async function addReply(id: string) {
    const { value, isConfirmed } = await Swal.fire({
      title: t("yourSide"),
      input: "textarea",
      inputPlaceholder: t("placeholder"),
      showCancelButton: true,
      confirmButtonText: t("add"),
      cancelButtonText: t("cancel"),
      confirmButtonColor: "#1a4731",
      inputValidator: (v) => (v.trim().length < 30 ? t("minChars") : undefined),
    });
    if (isConfirmed && value) reply.mutate({ id, statement: value });
  }

  const rows: Row[] = data?.disputes ?? [];
  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-headline text-2xl font-bold text-primary">{t("title")}</h1>
        <p className="text-primary/70 text-sm mt-1">
          {t("subtitle")}
        </p>
      </div>
      {isLoading ? (
        <p className="text-sm text-primary/70">{t("loading")}</p>
      ) : rows.length === 0 ? (
        <p className="text-sm text-primary/70">{t("none")}</p>
      ) : (
        <div className="space-y-4">
          {rows.map((d) => {
            const active = d.status === "open" || d.status === "under_review";
            const canReply = active && !d.buyerStatement && now - new Date(d.workerStatementAt ?? d.createdAt).getTime() < REPLY_MS;
            const automatic = d.openedBy === "system";
            const when = formatDateTime(d.createdAt, locale);
            return (
              <div key={d._id} className="bg-white rounded-xl border border-primary/5 shadow-sm p-5 space-y-2 text-sm">
                <div className="flex justify-between gap-3">
                  <p className="font-semibold text-primary">{d.submission?.taskTitle ?? t("task")}</p>
                  <span className="text-xs text-primary/70">{automatic && d.status === "withdrawn" ? t("acceptedByWorker") : t.has(`status.${d.status}`) ? t(`status.${d.status}`) : d.status}</span>
                </div>
                <p className="text-xs text-primary/70">
                  {automatic ? t("sentToAdmin", { when }) : t("appealed", { when })} · {t("coins", { n: formatNumber(d.submission?.payableAmount ?? 0, locale) })}
                </p>
                {automatic && active && <p className="text-xs text-primary/70">{t("whyChecked")}</p>}
                {d.submission?.rejectionReason && <p><b>{t("yourReason")}</b> {d.submission.rejectionReason}</p>}
                {d.workerStatement ? <p><b>{t("workerSays")}</b> {d.workerStatement}</p> : active && <p className="text-primary/70">{t("workerSilent")}</p>}
                {d.workerEvidence.map((u) => (
                  <a key={u} href={u} target="_blank" rel="noreferrer" className="block text-secondary underline break-all">{u}</a>
                ))}
                {d.buyerStatement && <p><b>{t("yourReply")}</b> {d.buyerStatement}</p>}
                {d.adminNote && <p><b>{t("adminNote")}</b> {d.adminNote}</p>}
                {canReply && (
                  <button onClick={() => addReply(d._id)} className="px-3 py-1.5 rounded-lg bg-primary text-white text-xs">
                    {t("add")}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
