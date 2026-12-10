import { MdAssignment, MdToll } from 'react-icons/md';
import { getAdminViewer } from "@/lib/admin-page";
import { maskEmailFields } from "@/lib/privacy";
import { connectDB } from "@/lib/db";
import Submission from "@/models/Submission";
import Badge from "@/components/ui/Badge";
import StatCard from "@/components/shared/StatCard";
import { getLocale, getTranslations } from "next-intl/server";
import { formatDate, formatNumber } from "@/lib/format";
import type { Locale } from "@/i18n/config";

const LIMIT = 50;

export default async function AdminSubmissionsPage() {
  const viewer = await getAdminViewer();
  const t = await getTranslations("adminSubmissions");
  const locale = (await getLocale()) as Locale;
  const n = (v: number) => formatNumber(v, locale);
  await connectDB();

  const [all, pending, approved, rejected] = await Promise.all([
    Submission.countDocuments(),
    Submission.countDocuments({ status: "pending" }),
    Submission.countDocuments({ status: "approved" }),
    Submission.countDocuments({ status: "rejected" }),
  ]);

  const submissions = await Submission.find()
    .sort("-createdAt")
    .limit(LIMIT)
    .lean();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-headline text-2xl font-bold text-primary">
          {t("title")}
        </h1>
        <p className="text-primary/70 text-sm mt-1">
          {t("subtitle", { limit: n(LIMIT) })}
        </p>
      </div>


      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label={t("total")} value={n(all)} icon="assignment" />
        <StatCard label={t("pendingReview")} value={n(pending)} icon="pending" />
        <StatCard label={t("approved")} value={n(approved)} icon="check_circle" />
        <StatCard label={t("rejected")} value={n(rejected)} icon="cancel" accent />
      </div>


      <div className="bg-white rounded-xl border border-primary/5 shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-primary/5 flex items-center justify-between">
          <h2 className="font-bold text-primary">{t("recent")}</h2>
          <span className="text-xs text-primary/70">
            {t("shown", { count: n(submissions.length) })}
          </span>
        </div>

        {submissions.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 gap-3">
            <MdAssignment className="text-5xl text-primary/20 block mb-3 mx-auto" />
            <p className="text-primary/70 text-sm">{t("empty")}</p>
          </div>
        ) : (
          <>

            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-background border-b border-primary/5">
                  <tr>
                    {[
                      t("colWorker"),
                      t("colTask"),
                      t("colBuyer"),
                      t("colPayout"),
                      t("colStatus"),
                      t("colDate"),
                    ].map((h) => (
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
                  {maskEmailFields(submissions, ["workerEmail"], viewer).map((s) => (
                    <tr
                      key={String(s._id)}
                      className="hover:bg-background/50 transition-colors"
                    >
                      <td className="px-6 py-4">
                        <p className="font-medium text-primary">
                          {s.workerName}
                        </p>
                        <p className="text-xs text-primary/70">
                          {s.workerEmail}
                        </p>
                      </td>
                      <td className="px-6 py-4 max-w-[180px]">
                        <p className="font-medium text-primary truncate">
                          {s.taskTitle}
                        </p>
                      </td>
                      <td className="px-6 py-4 text-primary/70">
                        {s.taskBuyerName}
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-1">
                          <MdToll className="text-sm text-amber-500" />
                          <span className="font-bold text-primary">
                            {n(s.payableAmount)}
                          </span>
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <Badge status={s.status} />
                      </td>
                      <td className="px-6 py-4 text-primary/70 text-xs whitespace-nowrap">
                        {formatDate(s.createdAt as unknown as string, locale)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>


            <div className="md:hidden divide-y divide-primary/5">
              {maskEmailFields(submissions, ["workerEmail"], viewer).map((s) => (
                <div
                  key={String(s._id)}
                  className="px-4 py-4 space-y-2 hover:bg-background/60 transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-full bg-secondary/10 flex items-center justify-center shrink-0 text-secondary font-bold text-sm">
                      {s.workerName?.[0]?.toUpperCase()}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold text-primary text-sm truncate">
                        {s.workerName}
                      </p>
                      <p className="text-xs text-primary/70 truncate">
                        {s.taskTitle}
                      </p>
                    </div>
                    <Badge status={s.status} />
                  </div>
                  <div className="flex items-center gap-2 flex-wrap pl-12">
                    <div className="flex items-center gap-1 bg-amber-50 px-2 py-1 rounded-lg">
                      <MdToll className="text-sm text-amber-500" />
                      <span className="text-xs font-bold text-primary">
                        {n(s.payableAmount)}
                      </span>
                    </div>
                    <span className="text-xs text-primary/30">
                      {formatDate(s.createdAt as unknown as string, locale)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
