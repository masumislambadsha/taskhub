import { getAdminViewer } from "@/lib/admin-page";
import { maskEmail, shouldMaskEmails } from "@/lib/privacy";
import iconMap from '@/lib/iconMap';
import { MdCategory } from 'react-icons/md';
import { connectDB } from "@/lib/db";

import User from "@/models/User";
import Task from "@/models/Task";
import Submission from "@/models/Submission";
import Withdrawal from "@/models/Withdrawal";
import { getLocale, getTranslations } from "next-intl/server";
import { payoutMethodName } from "@/lib/payout-methods";
import { formatDateTime, formatNumber } from "@/lib/format";
import type { Locale } from "@/i18n/config";
import ActivityFilter from "@/components/admin/ActivityFilter";

type LogEntry = {
  id: string;
  icon: string;
  iconBg: string;
  iconColor: string;
  title: string;
  detail: string;
  time: Date;
  tag: string;
  tagColor: string;
};

export default async function AdminActivityPage({
  searchParams,
}: {
  searchParams: Promise<{ filter?: string }>;
}) {
  const viewer = await getAdminViewer();
  await connectDB();
  const filter = (await searchParams).filter || "all";
  const t = await getTranslations("adminActivity");
  const tm = await getTranslations("payoutMethods");
  const tStatus = await getTranslations("status");
  const locale = (await getLocale()) as Locale;
  const n = (v: number) => formatNumber(v, locale);
  const PER_KIND = 10;
  const SHOWN = 50;
  const statusText = (s: string) => (tStatus.has(s) ? tStatus(s) : s);

  const [recentUsers, recentTasks, recentSubmissions, recentWithdrawals] =
    await Promise.all([
      User.find().sort("-createdAt").limit(PER_KIND).lean(),
      Task.find().sort("-createdAt").limit(PER_KIND).lean(),
      Submission.find().sort("-createdAt").limit(PER_KIND).lean(),
      Withdrawal.find().sort("-createdAt").limit(PER_KIND).lean(),
    ]);

  const tSubmission = (status: string) => (t.has(`submission.${status}`) ? t(`submission.${status}`) : statusText(status));

  const logs: LogEntry[] = [
    ...recentUsers.map((u) => ({
      id: String(u._id),
      icon: "person_add",
      iconBg: "bg-secondary/10",
      iconColor: "text-secondary",
      title: t("registered", { role: statusText(u.role) }),
      detail: `${u.name} · ${shouldMaskEmails(viewer) && viewer.id !== String(u._id) ? maskEmail(u.email) : u.email}`,
      time: new Date(u.createdAt as unknown as string),
      tag: statusText(u.role),
      type: "users",
      tagColor: "bg-secondary/10 text-secondary",
    })),
    ...recentTasks.map((task) => ({
      id: String(task._id),
      icon: "add_task",
      iconBg: "bg-primary/5",
      iconColor: "text-primary",
      title: t("taskCreated"),
      detail: task.title,
      time: new Date(task.createdAt as unknown as string),
      tag: statusText(task.status),
      type: "tasks",
      tagColor: "bg-amber-50 text-amber-700",
    })),
    ...recentSubmissions.map((s) => ({
      id: String(s._id),
      icon: "assignment_turned_in",
      iconBg:
        s.status === "approved"
          ? "bg-secondary/10"
          : s.status === "rejected"
            ? "bg-red-50"
            : "bg-amber-50",
      iconColor:
        s.status === "approved"
          ? "text-secondary"
          : s.status === "rejected"
            ? "text-red-700"
            : "text-amber-700",
      title: tSubmission(s.status),
      detail: `${s.workerName} → ${s.taskTitle}`,
      time: new Date(s.updatedAt as unknown as string),
      tag: statusText(s.status),
      type: "submissions",
      tagColor:
        s.status === "approved"
          ? "bg-secondary/10 text-secondary"
          : s.status === "rejected"
            ? "bg-red-50 text-red-700"
            : "bg-amber-50 text-amber-700",
    })),
    ...recentWithdrawals.map((w) => ({
      id: String(w._id),
      icon: "account_balance_wallet",
      iconBg: "bg-primary/5",
      iconColor: "text-primary",
      title: t("withdrawalRequested"),
      detail: t("withdrawalDetail", { name: w.workerName, coins: n(w.coinRequested), system: payoutMethodName(tm, w.paymentSystem) }),
      time: new Date(w.createdAt as unknown as string),
      tag: statusText(w.status),
      type: "withdrawals",
      tagColor:
        w.status === "approved"
          ? "bg-secondary/10 text-secondary"
          : w.status === "rejected"
            ? "bg-red-50 text-red-700"
            : "bg-amber-50 text-amber-700",
    })),
  ]
    .filter((log) => filter === "all" || log.type === filter)
    .sort((a, b) => b.time.getTime() - a.time.getTime())
    .slice(0, SHOWN);

  return (
    <div className="space-y-8">
      
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-headline text-2xl font-bold text-primary">
            {t("title")}
          </h1>
          <p className="text-primary/70 text-sm mt-1">
            {t("subtitle", { perKind: n(PER_KIND), shown: n(SHOWN) })}
          </p>
        </div>
        <ActivityFilter />
      </div>

      
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: t("statUsers"), value: recentUsers.length, icon: "person_add" },
          { label: t("statTasks"), value: recentTasks.length, icon: "add_task" },
          {
            label: t("statSubmissions"),
            value: recentSubmissions.length,
            icon: "assignment",
          },
          {
            label: t("statWithdrawals"),
            value: recentWithdrawals.length,
            icon: "payments",
          },
        ].map((s) => (
          <div
            key={s.label}
            className="bg-white rounded-xl p-4 sm:p-5 border border-primary/5 shadow-sm"
          >
            {(() => { const Icon = iconMap[s.icon] ?? MdCategory; return <Icon className="text-xl text-secondary" />; })()}
            <div className="text-2xl font-bold font-headline text-primary">
              {n(s.value)}
            </div>
            <div className="text-xs text-primary/70 mt-1">
              {t("recent", { label: s.label })}
            </div>
          </div>
        ))}
      </div>

      
      <div className="bg-white rounded-xl border border-primary/5 shadow-sm overflow-hidden">
        <div className="px-4 sm:px-6 py-4 border-b border-primary/5">
          <h2 className="font-bold text-primary">{t("recentActivity")}</h2>
        </div>
        <div className="divide-y divide-primary/5">
          {logs.map((log) => (
            <div
              key={log.id + log.title}
              className="px-4 sm:px-6 py-3 sm:py-4 flex items-start gap-3 sm:gap-4 hover:bg-slate-50 transition-colors"
            >
              <div
                className={`w-9 h-9 sm:w-10 sm:h-10 rounded-full flex items-center justify-center shrink-0 ${log.iconBg}`}
              >
                {(() => { const Icon = iconMap[log.icon] ?? MdCategory; return <Icon className={`text-lg ${log.iconColor}`} />; })()}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <p className="font-semibold text-primary text-sm">
                    {log.title}
                  </p>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${log.tagColor}`}
                  >
                    {log.tag}
                  </span>
                </div>
                <p className="text-xs text-primary/70 mt-0.5 truncate">
                  {log.detail}
                </p>
                
                <p className="text-xs text-primary/70 mt-1 sm:hidden">
                  {formatDateTime(log.time, locale)}
                </p>
              </div>
              <span className="text-xs text-primary/70 shrink-0 whitespace-nowrap hidden sm:block">
                {formatDateTime(log.time, locale)}
              </span>
            </div>
          ))}
          {logs.length === 0 && (
            <p className="text-center text-primary/70 text-sm py-10">
              {t("empty")}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}


