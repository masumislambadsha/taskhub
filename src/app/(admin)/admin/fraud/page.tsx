"use client";

import axios from "axios";
import toast from "react-hot-toast";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { useApiError } from "@/lib/use-api-error";
import { formatDateTime, formatNumber } from "@/lib/format";
import type { Locale } from "@/i18n/config";
import { useReadOnly } from "@/hooks/useReadOnly";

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
  createdAt: string;
  userName: string | null;
  otherUserName: string | null;
  taskTitle?: string | null;
  evidence: { distance?: number; sameWorker?: boolean; role?: "copy" | "original"; accounts?: number; usernamesDiffer?: boolean; policyCategory?: string; policyReason?: string };
  submission: SubInfo | null;
  otherSubmission: SubInfo | null;
}

const SEVERITY = { high: "bg-red-100 text-red-700", medium: "bg-amber-100 text-amber-700", low: "bg-primary/10 text-primary/70" };

export default function AdminFraudPage() {
  const t = useTranslations("adminFraud");
  const errorText = useApiError();
  const locale = useLocale() as Locale;
  const n = (v: number) => formatNumber(v, locale);
  const qc = useQueryClient();
  const { readOnly, readOnlyTitle } = useReadOnly();
  const list = useQuery({
    queryKey: ["admin-fraud-flags"],
    queryFn: () => axios.get("/api/v1/admin/fraud-flags").then((r) => r.data),
  });
  const review = useMutation({
    mutationFn: (v: { id: string; status: "dismissed" | "confirmed" }) =>
      axios.patch(`/api/v1/admin/fraud-flags/${v.id}`, { status: v.status }),
    onSuccess: () => {
      toast.success(t("saved"));
      qc.invalidateQueries({ queryKey: ["admin-fraud-flags"] });
    },
    onError: (err) => toast.error(errorText(err)),
  });
  const banGroup = useMutation({
    mutationFn: (id: string) => axios.post(`/api/v1/admin/fraud-flags/${id}/ban-group`).then((r) => r.data),
    onSuccess: (d: { suspended: number; frozenWithdrawals: number }) => {
      toast.success(t("banned", { suspended: d.suspended, frozen: d.frozenWithdrawals }));
      qc.invalidateQueries({ queryKey: ["admin-fraud-flags"] });
    },
    onError: (err) => toast.error(errorText(err)),
  });
  const flags: Flag[] = list.data?.flags ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-headline text-2xl font-bold text-primary">{t("title")}</h1>
        <p className="text-primary/60 text-sm mt-1">{t("subtitle")}</p>
      </div>
      <div className="bg-white rounded-xl border border-primary/5 shadow-sm overflow-x-auto">
        {list.error ? (
          <p className="p-6 text-sm text-red-600">{errorText(list.error)}</p>
        ) : list.isLoading ? (
          <p className="p-6 text-sm text-primary/40">{t("loading")}</p>
        ) : flags.length === 0 ? (
          <p className="p-6 text-sm text-primary/40">{t("empty")}</p>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-primary/50 border-b border-primary/5">
                <th className="px-4 py-3">{t("colSeverity")}</th>
                <th className="px-4 py-3">{t("colType")}</th>
                <th className="px-4 py-3">{t("colWorker")}</th>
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
                      <span className="block text-xs text-primary/40">{f.evidence.role === "original" ? t("earlier") : t("later")}</span>
                    )}
                  </td>
                  <td className="px-4 py-3">{f.submission?.taskTitle ?? f.taskTitle ?? "-"}</td>
                  <td className="px-4 py-3">
                    {f.type === "task_policy" ? t(`policyCategory.${f.evidence.policyCategory ?? "other"}`) : f.evidence.sameWorker ? t("ownEarlier") : f.otherUserName}
                    <span className="block text-xs text-primary/40">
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
                  <td className="px-4 py-3 text-primary/50">{formatDateTime(f.createdAt, locale)}</td>
                  <td className="px-4 py-3 text-right space-x-2 whitespace-nowrap">
                    {f.accountLevel && (
                      <button
                        disabled={readOnly || banGroup.isPending}
                        title={readOnlyTitle}
                        onClick={() => {
                          if (window.confirm(t("banGroupConfirm", { name: f.userName ?? "" }))) banGroup.mutate(f._id);
                        }}
                        className="px-3 py-1.5 rounded-lg bg-red-600 text-white hover:bg-red-700 disabled:opacity-40"
                      >
                        {t("banGroup")}
                      </button>
                    )}
                    <button
                      disabled={readOnly || review.isPending}
                      title={readOnlyTitle}
                      onClick={() => review.mutate({ id: f._id, status: "dismissed" })}
                      className="px-3 py-1.5 rounded-lg border border-primary/20 text-primary hover:border-secondary disabled:opacity-40"
                    >
                      {t("dismiss")}
                    </button>
                    <button
                      disabled={readOnly || review.isPending}
                      title={readOnlyTitle}
                      onClick={() => review.mutate({ id: f._id, status: "confirmed" })}
                      className="px-3 py-1.5 rounded-lg bg-primary text-white hover:bg-primary/90 disabled:opacity-40"
                    >
                      {t("confirm")}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
