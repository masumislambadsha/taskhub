"use client";

import { useState } from "react";
import axios from "axios";
import toast from "react-hot-toast";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { useApiError } from "@/lib/use-api-error";
import { formatDateTime, formatNumber } from "@/lib/format";
import type { Locale } from "@/i18n/config";
import { useReadOnly } from "@/hooks/useReadOnly";
import LinkedAccounts from "./LinkedAccounts";

interface SubInfo {
  taskTitle: string;
  proofImageUrl?: string;
  workerName: string;
}
interface Flag {
  _id: string;
  type: "duplicate_proof" | "shared_device" | "self_dealing" | "task_policy";
  accountLevel?: boolean;
  severity: "low" | "medium" | "high";
  status: Status;
  createdAt: string;
  reviewedAt?: string;
  userName: string | null;
  otherUserName: string | null;
  taskTitle?: string | null;
  evidence: { distance?: number; sameWorker?: boolean; role?: "copy" | "original"; accounts?: number; usernamesDiffer?: boolean; policyCategory?: string; policyReason?: string };
  submission: SubInfo | null;
  otherSubmission: SubInfo | null;
}

const STATUSES = ["open", "confirmed", "dismissed"] as const;
type Status = (typeof STATUSES)[number];
const SEVERITY = { high: "bg-red-100 text-red-700", medium: "bg-amber-100 text-amber-700", low: "bg-primary/10 text-primary/70" };

export default function AdminFraudPage() {
  const t = useTranslations("adminFraud");
  const errorText = useApiError();
  const locale = useLocale() as Locale;
  const n = (v: number) => formatNumber(v, locale);
  const qc = useQueryClient();
  const { readOnly, readOnlyTitle } = useReadOnly();
  const [status, setStatus] = useState<Status>("open");
  const [group, setGroup] = useState<string | null>(null);
  const list = useQuery({
    queryKey: ["admin-fraud-flags", status],
    queryFn: () => axios.get("/api/v1/admin/fraud-flags", { params: { status } }).then((r) => r.data),
  });
  const review = useMutation({
    mutationFn: ({ id, ...answer }: { id: string; from: Status; status: Status }) => axios.patch(`/api/v1/admin/fraud-flags/${id}`, answer),
    onSuccess: () => {
      toast.success(t("saved"));
      qc.invalidateQueries({ queryKey: ["admin-fraud-flags"] });
    },
    onError: (err) => toast.error(errorText(err)),
  });
  const flags: Flag[] = list.data?.flags ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-headline text-2xl font-bold text-primary">{t("title")}</h1>
        <p className="text-primary/70 text-sm mt-1">{t("subtitle")}</p>
      </div>
      <label className="flex items-center gap-2 text-xs text-primary/70 w-fit">
        {t("filter")}
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value as Status)}
          className="px-3 py-2 rounded-lg border border-primary/20 bg-white text-sm text-primary"
        >
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {t(`status.${s}`)}
            </option>
          ))}
        </select>
      </label>
      <div className="bg-white rounded-xl border border-primary/5 shadow-sm overflow-x-auto">
        {list.error ? (
          <p className="p-6 text-sm text-red-600">{errorText(list.error)}</p>
        ) : list.isLoading ? (
          <p className="p-6 text-sm text-primary/70">{t("loading")}</p>
        ) : flags.length === 0 ? (
          <p className="p-6 text-sm text-primary/70">{t(status === "open" ? "empty" : "none")}</p>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-primary/70 border-b border-primary/5">
                <th className="px-4 py-3">{t("colSeverity")}</th>
                <th className="px-4 py-3">{t("colType")}</th>
                <th className="px-4 py-3">{t("colAccount")}</th>
                <th className="px-4 py-3">{t("colTask")}</th>
                <th className="px-4 py-3">{t("colMatches")}</th>
                <th className="px-4 py-3">{t("colScreenshots")}</th>
                <th className="px-4 py-3">{t("colWhen")}</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody>
              {flags.map((f) => (
                <tr key={f._id} className="border-b border-primary/5 last:border-0 align-top">
                  <td className="px-4 py-3">
                    <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${SEVERITY[f.severity]}`}>{t(`severity.${f.severity}`)}</span>
                  </td>
                  <td className="px-4 py-3">{t(`type.${f.type}`)}</td>
                  <td className="px-4 py-3">
                    {f.userName}
                    {f.type === "duplicate_proof" && (
                      <span className="block text-xs text-primary/70">{f.evidence.role === "original" ? t("earlier") : t("later")}</span>
                    )}
                  </td>
                  <td className="px-4 py-3">{f.submission?.taskTitle ?? f.taskTitle ?? "-"}</td>
                  <td className="px-4 py-3">
                    {f.type === "task_policy" ? t(`policyCategory.${f.evidence.policyCategory ?? "other"}`) : f.evidence.sameWorker ? t("ownEarlier") : f.otherUserName}
                    <span className="block text-xs text-primary/70">
                      {f.type === "task_policy"
                        ? f.evidence.policyReason
                        : f.type === "shared_device"
                        ? t("accounts", { count: f.evidence.accounts ?? 0 })
                        : f.type === "self_dealing"
                          ? t("selfDealing")
                          : f.evidence.distance === 0
                            ? t("identical")
                            : t("bitsDiffer", { distance: n(f.evidence.distance ?? 0), bits: n(64) })}
                    </span>
                    {f.evidence.usernamesDiffer && <span className="block text-xs text-amber-700">{t("usernamesDiffer")}</span>}
                  </td>
                  <td className="px-4 py-3 space-x-2">
                    {f.submission?.proofImageUrl && (
                      <a href={f.submission.proofImageUrl} target="_blank" rel="noreferrer noopener" className="text-secondary underline">
                        {t("this")}
                      </a>
                    )}
                    {f.otherSubmission?.proofImageUrl && (
                      <a href={f.otherSubmission.proofImageUrl} target="_blank" rel="noreferrer noopener" className="text-secondary underline">
                        {t("other")}
                      </a>
                    )}
                  </td>
                  <td className="px-4 py-3 text-primary/70">
                    {formatDateTime(f.createdAt, locale)}
                    {f.reviewedAt && <span className="block text-xs">{t("reviewed", { when: formatDateTime(f.reviewedAt, locale) })}</span>}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap justify-end gap-2 min-w-44 [&>button]:whitespace-nowrap">
                      {f.accountLevel && (
                        <button onClick={() => setGroup(f._id)} className="px-3 py-1.5 rounded-lg border border-primary/20 text-primary hover:border-secondary">
                          {t("group.open")}
                        </button>
                      )}
                      {f.status !== "dismissed" && (
                        <button
                          disabled={readOnly || review.isPending}
                          title={readOnlyTitle}
                          onClick={() => review.mutate({ id: f._id, from: f.status, status: "dismissed" })}
                          className="px-3 py-1.5 rounded-lg border border-primary/20 text-primary hover:border-secondary disabled:opacity-40"
                        >
                          {t("dismiss")}
                        </button>
                      )}
                      {f.status === "open" && (
                        <button
                          disabled={readOnly || review.isPending}
                          title={readOnlyTitle}
                          onClick={() => review.mutate({ id: f._id, from: f.status, status: "confirmed" })}
                          className="px-3 py-1.5 rounded-lg bg-primary text-white hover:bg-primary/90 disabled:opacity-40"
                        >
                          {t("confirm")}
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      {group && <LinkedAccounts flagId={group} onClose={() => setGroup(null)} />}
    </div>
  );
}
