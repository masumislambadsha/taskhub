"use client";

import axios from "axios";
import Link from "next/link";
import Swal from "sweetalert2";
import toast from "react-hot-toast";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import Badge from "@/components/ui/Badge";
import Dialog from "@/components/ui/Dialog";
import { useReadOnly } from "@/hooks/useReadOnly";
import type { Locale } from "@/i18n/config";
import type { GroupAction, LinkedGroup } from "@/lib/fraud/linked-group";
import { formatDate, formatNumber } from "@/lib/format";
import { isAdminRole } from "@/lib/roles";
import { useApiError } from "@/lib/use-api-error";

const BUTTON: Record<GroupAction, string> = {
  dismiss: "border border-primary/20 text-primary hover:border-secondary",
  warn: "bg-primary text-white hover:bg-primary/90",
  ban: "bg-red-600 text-white hover:bg-red-700",
};

/** The accounts behind a "linked accounts" flag, and one answer for all of them: dismiss, warn or suspend. */
export default function LinkedAccounts({ flagId, onClose }: { flagId: string; onClose: () => void }) {
  const t = useTranslations("adminFraud.group");
  const tc = useTranslations("common");
  const errorText = useApiError();
  const locale = useLocale() as Locale;
  const n = (v: number) => formatNumber(v, locale);
  const day = (iso: string) => formatDate(iso, locale);
  const qc = useQueryClient();
  const { readOnly, readOnlyTitle, userId } = useReadOnly();
  const url = `/api/v1/admin/fraud-flags/${flagId}`;

  const group = useQuery({
    queryKey: ["admin-fraud-group", flagId],
    queryFn: () => axios.get<LinkedGroup>(`${url}/group`).then((r) => r.data),
  });
  const { state, accounts = [], devices, work, flags = { open: 0, confirmed: 0 } } = group.data ?? {};
  // The server skips admins and refuses a warning or a ban by somebody who is in the group.
  const yours = accounts.some((a) => a._id === userId);
  const others = accounts.filter((a) => !isAdminRole(a.role));
  const active = others.filter((a) => a.status !== "suspended").length;
  const offered: Record<GroupAction, boolean> = {
    dismiss: flags.open + flags.confirmed > 0,
    warn: flags.open > 0 && active > 0 && !yours,
    ban: (active > 0 || others.some((a) => a.withdrawals.count > 0)) && !yours,
  };

  const answer = useMutation({
    mutationFn: async (action: GroupAction) => {
      const { data } = await (action === "ban" ? axios.post(`${url}/ban-group`, { state }) : axios.post(`${url}/group`, { action, state }));
      return { action, ...data };
    },
    onSuccess: ({ action, warned = 0, suspended = 0, frozenWithdrawals = 0 }) => {
      toast.success(t(`${action}.done`, { count: warned, suspended, frozen: frozenWithdrawals }));
      qc.invalidateQueries({ queryKey: ["admin-fraud-flags"] });
      onClose();
    },
    onError: (err) => {
      toast.error(errorText(err));
      // It may be another group by now.
      qc.invalidateQueries({ queryKey: ["admin-fraud-group", flagId] });
    },
  });

  async function ask(action: GroupAction) {
    const { isConfirmed } = await Swal.fire({
      title: t(`${action}.title`, { count: active }),
      text: t(`${action}.text`),
      icon: action === "ban" ? "warning" : "question",
      showCancelButton: true,
      confirmButtonText: t(`${action}.yes`),
      cancelButtonText: tc("cancel"),
      confirmButtonColor: action === "ban" ? "#b91c1c" : "#004030",
      background: "#fff9e5",
      color: "#00281d",
    });
    if (isConfirmed) answer.mutate(action);
  }

  return (
    <Dialog title={t("title")} onClose={onClose}>
      {group.error ? (
        <p className="text-sm text-red-600">{errorText(group.error)}</p>
      ) : !devices || !work ? (
        <p className="text-sm text-primary/70">{tc("loading")}</p>
      ) : (
        <>
          <div className="text-sm text-primary/70 space-y-1">
            <p>{t("subtitle")}</p>
            <p>{devices.lastUsed ? t("devices", { count: devices.shared, when: day(devices.lastUsed) }) : t("noDevice")}</p>
            {work.sent > 0 && <p>{t("work", work)}</p>}
          </div>
          <ul className="divide-y divide-primary/5 border-y border-primary/5">
            {accounts.map((a) => (
              <li key={a._id} data-testid="linked-account" className="py-3 text-xs text-primary/70 space-y-0.5">
                <div className="flex items-start justify-between gap-3">
                  <Link href={`/admin/ledger?account=user%3A${a._id}`} className="min-w-0 text-sm font-semibold text-primary hover:underline break-words">
                    {a.name}
                  </Link>
                  <div className="flex gap-1.5 flex-wrap justify-end shrink-0">
                    <Badge status={a.role} />
                    <Badge status={a.status} />
                  </div>
                </div>
                <p className="break-words">{a.email}</p>
                <p>
                  {t("joined", { when: day(a.joinedAt) })} · {t("coins", { count: a.coins })}
                  {a.withdrawals.count > 0 && <> · {t("withdrawals", { count: a.withdrawals.count, coins: n(a.withdrawals.coins) })}</>}
                </p>
                {a.warnedAt && <p className="font-semibold text-amber-700">{t("warnedOn", { when: day(a.warnedAt) })}</p>}
                {isAdminRole(a.role) && <p>{t("admin")}</p>}
              </li>
            ))}
          </ul>
          {yours && <p className="text-sm text-primary/70">{t("yours")}</p>}
          <div className="flex gap-2 flex-wrap">
            {(["dismiss", "warn", "ban"] as const)
              .filter((action) => offered[action])
              .map((action) => (
                <button
                  key={action}
                  onClick={() => ask(action)}
                  disabled={readOnly || answer.isPending}
                  title={readOnlyTitle}
                  className={`px-4 py-2 rounded-lg text-sm disabled:opacity-40 ${BUTTON[action]}`}
                >
                  {t(`${action}.button`)}
                </button>
              ))}
          </div>
        </>
      )}
    </Dialog>
  );
}
