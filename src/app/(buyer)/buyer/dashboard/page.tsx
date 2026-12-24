import { auth } from "@/lib/auth";
import { getLocale, getTranslations } from "next-intl/server";
import { formatDate, formatNumber } from "@/lib/format";
import type { Locale } from "@/i18n/config";
import { MdAddCircle, MdChevronRight, MdRateReview, MdToll } from 'react-icons/md';
import { connectDB } from "@/lib/db";
import Task from "@/models/Task";
import Submission from "@/models/Submission";
import mongoose from "mongoose";
import StatCard from "@/components/shared/StatCard";
import Badge from "@/components/ui/Badge";
import Link from "next/link";
import { autoApproveCountdownParts, countdownMessage } from "@/lib/countdown";
import { Suspense } from "react";
import ReferralCard, { ReferralCardFallback } from "@/components/ReferralCard";
import { format, subDays, startOfDay } from "date-fns";
import NamedIcon from "@/components/ui/NamedIcon";

export default async function BuyerDashboard() {
  const session = await auth();
  const t = await getTranslations("dashboard.buyer");
  const tc = await getTranslations("countdown");
  const referral = await getTranslations("referral");
  const locale = (await getLocale()) as Locale;
  await connectDB();

  const buyerId = new mongoose.Types.ObjectId(session!.user.id);

  // All three groups of queries are started together (one round trip to MongoDB, not three in a row).
  const sevenDaysAgo = startOfDay(subDays(new Date(), 6));
  const stage1 = Promise.all([
      Task.countDocuments({ buyerId: session!.user.id }),
      Task.countDocuments({ buyerId: session!.user.id, status: "open" }),
      Task.countDocuments({ buyerId: session!.user.id, status: "closed" }),
      Submission.countDocuments({
        taskBuyerId: session!.user.id,
        status: "pending",
      }),
    ]);

  const stage2 = Promise.all([
      Task.aggregate([
        { $match: { buyerId } },
        {
          $group: {
            _id: null,
            total: {
              $sum: { $multiply: ["$requiredWorkers", "$payableAmount"] },
            },
          },
        },
      ]),
      Submission.countDocuments({
        taskBuyerId: session!.user.id,
        status: "approved",
      }),
      Submission.countDocuments({
        taskBuyerId: session!.user.id,
        status: "rejected",
      }),
      Submission.find({ taskBuyerId: session!.user.id, status: "pending" })
        // "Needs review": the ones closest to auto-approving come first (oldest first).
        .sort("autoApproveAt createdAt")
        .limit(5)
        .lean(),
    ]);


  const stage3 = Promise.resolve(Task.aggregate([
    { $match: { buyerId, createdAt: { $gte: sevenDaysAgo } } },
    {
      $group: {
        _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } },
        count: { $sum: 1 },
      },
    },
    { $sort: { _id: 1 } },
  ]));
  const [[totalTasks, openTasks, closedTasks, pendingSubmissions], [coinsSpentAgg, approvedCount, rejectedCount, recentSubmissions], dailyTasks] =
    await Promise.all([stage1, stage2, stage3]);
  const coinsSpent = coinsSpentAgg[0]?.total ?? 0;
  const totalSubmissions = approvedCount + rejectedCount + pendingSubmissions;
  const approvalRate =
    totalSubmissions > 0
      ? Math.round((approvedCount / totalSubmissions) * 100)
      : 0;

  const taskMap: Record<string, number> = {};
  for (let i = 6; i >= 0; i--) {
    taskMap[format(subDays(new Date(), i), "yyyy-MM-dd")] = 0;
  }
  dailyTasks.forEach((d) => {
    taskMap[d._id] = d.count;
  });
  const chartData = Object.entries(taskMap).map(([date, count]) => ({
    label: formatDate(new Date(date + "T12:00:00+06:00"), locale, { dateStyle: undefined, weekday: "short" }),
    count,
  }));
  const maxCount = Math.max(...chartData.map((d) => d.count), 1);

  return (
    <div className="space-y-8">
      
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="font-headline text-2xl font-bold text-primary">
            {t("welcome", { name: session!.user.name?.split(" ")[0] ?? "" })}
          </h1>
          <p className="text-primary/70 text-sm mt-1">
            {formatDate(new Date(), locale, { dateStyle: undefined, weekday: "long", year: "numeric", month: "long", day: "numeric" })}
          </p>
        </div>
        <Link
          href="/buyer/tasks/new"
          className="flex items-center gap-2 bg-primary text-white px-5 py-2.5 rounded-xl font-semibold text-sm hover:bg-primary/90 transition-colors"
        >
          <MdAddCircle className="text-sm" />
          {t("createTask")}
        </Link>
      </div>

      
      <Suspense fallback={<ReferralCardFallback label={referral("label")} />}>
        <ReferralCard userId={session!.user.id} />
      </Suspense>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label={t("totalTasks")} value={totalTasks} icon="task" />
        <StatCard
          label={t("pendingReviews")}
          value={pendingSubmissions}
          icon="rate_review"
        />
        <StatCard
          label={t("coinsBalance")}
          value={session!.user.coins}
          icon="toll"
        />
        <StatCard
          label={t("coinsSpent")}
          value={coinsSpent}
          icon="payments"
          accent
        />
      </div>

      
      <div className="grid lg:grid-cols-3 gap-6">
        
        <div id="task-activity" className="lg:col-span-2 bg-white rounded-xl border border-primary/5 shadow-sm p-6">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h2 className="font-bold text-primary">{t("taskActivity")}</h2>
              <p className="text-xs text-primary/70 mt-0.5">
                {t("last7")}
              </p>
            </div>
            <span className="text-2xl font-headline font-bold text-secondary">
              {t.rich("tasksTotal", { n: chartData.reduce((s, d) => s + d.count, 0), small: (text) => <span className="text-sm font-normal text-primary/70">{text}</span> })}
            </span>
          </div>
          <div className="flex items-end gap-2 h-32">
            {chartData.map((d) => (
              <div
                key={d.label}
                className="flex-1 flex flex-col items-center gap-1"
              >
                <span className="text-[10px] text-secondary font-bold">
                  {d.count > 0 ? formatNumber(d.count, locale) : ""}
                </span>
                <div
                  className="w-full rounded-t-md bg-secondary/10 relative overflow-hidden"
                  style={{ height: "80px" }}
                >
                  <div
                    className="absolute bottom-0 w-full bg-secondary rounded-t-md transition-all"
                    style={{ height: `${(d.count / maxCount) * 100}%` }}
                  />
                </div>
                <span className="text-[10px] text-primary/70 font-medium">
                  {d.label}
                </span>
              </div>
            ))}
          </div>
        </div>

        
        <div className="bg-white rounded-xl border border-primary/5 shadow-sm p-6 flex flex-col gap-5">
          <h2 className="font-bold text-primary">{t("overview")}</h2>

          <div>
            <div className="flex justify-between text-sm mb-1.5">
              <span className="text-primary/70">{t("approvalRate")}</span>
              <span className="font-bold text-primary">{formatNumber(approvalRate, locale)}%</span>
            </div>
            <div className="h-2 bg-primary/5 rounded-full overflow-hidden">
              <div
                className="h-full bg-secondary rounded-full transition-all"
                style={{ width: `${approvalRate}%` }}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="bg-green-50 rounded-lg p-3 text-center">
              <p className="text-xl font-headline font-bold text-green-700">
                {formatNumber(openTasks, locale)}
              </p>
              <p className="text-[10px] uppercase tracking-wider text-green-700 font-bold mt-0.5">
                {t("openTasks")}
              </p>
            </div>
            <div className="bg-primary/5 rounded-lg p-3 text-center">
              <p className="text-xl font-headline font-bold text-primary">
                {formatNumber(closedTasks, locale)}
              </p>
              <p className="text-[10px] uppercase tracking-wider text-primary/70 font-bold mt-0.5">
                {t("closedTasks")}
              </p>
            </div>
            <div className="bg-amber-50 rounded-lg p-3 text-center">
              <p className="text-xl font-headline font-bold text-amber-700">
                {formatNumber(approvedCount, locale)}
              </p>
              <p className="text-[10px] uppercase tracking-wider text-amber-700 font-bold mt-0.5">
                {t("approved")}
              </p>
            </div>
            <div className="bg-red-50 rounded-lg p-3 text-center">
              <p className="text-xl font-headline font-bold text-red-700">
                {formatNumber(rejectedCount, locale)}
              </p>
              <p className="text-[10px] uppercase tracking-wider text-red-700 font-bold mt-0.5">
                {t("rejected")}
              </p>
            </div>
          </div>
        </div>
      </div>

      
      <div className="grid lg:grid-cols-3 gap-6">
        
        <div id="submissions-to-review" className="lg:col-span-2 bg-white rounded-xl border border-primary/5 shadow-sm">
          <div className="px-6 py-4 border-b border-primary/5 flex items-center justify-between">
            <h2 className="font-bold text-primary">{t("needsReview")}</h2>
            <Link
              href="/buyer/submissions"
              className="text-xs text-secondary hover:underline"
            >
              {t("viewAll")}
            </Link>
          </div>
          {recentSubmissions.length === 0 ? (
            <div className="py-14 text-center flex justify-center items-center flex-col">
              <MdRateReview className="text-4xl text-primary/20 block mb-3 mx-auto" />
              <p className="text-primary/70 text-sm">{t("noPending")}</p>
              <Link
                href="/buyer/tasks/new"
                className="mt-4 inline-block text-secondary text-sm font-semibold hover:underline"
              >
                {t("getStarted")}
              </Link>
            </div>
          ) : (
            <div className="divide-y divide-primary/5">
              {recentSubmissions.map((s) => (
                <div
                  key={String(s._id)}
                  className="px-6 py-3.5 flex items-center justify-between gap-4"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-primary text-sm truncate">
                      {s.taskTitle}
                    </p>
                    <p className="text-xs text-primary/70 mt-0.5">
                      {t("byWorker", { name: s.workerName })} ·{" "}
                      {formatDate(s.createdAt, locale)}
                      {s.autoApproveAt && (
                        <> · {countdownMessage(tc, autoApproveCountdownParts(new Date(s.autoApproveAt)), (v) => formatNumber(v, locale))}</>
                      )}
                    </p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="flex items-center gap-1 text-sm font-bold text-secondary">
                      <MdToll className="text-sm text-amber-500" />
                      {formatNumber(s.payableAmount, locale)}
                    </span>
                    <Badge status={s.status} />
                    <Link
                      href="/buyer/submissions"
                      className="text-xs text-secondary hover:underline"
                    >
                      {t("review")}
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        
        <div className="bg-white rounded-xl border border-primary/5 shadow-sm divide-y divide-primary/5">
          {[
            {
              href: "/buyer/tasks/new",
              icon: "add_circle",
              label: t("createNew"),
              desc: t("coinsAvailable", { n: formatNumber(session!.user.coins, locale) }),
            },
            {
              href: "/buyer/tasks",
              icon: "task",
              label: t("myTasks"),
              desc: t("openClosed", { open: formatNumber(openTasks, locale), closed: formatNumber(closedTasks, locale) }),
            },
            {
              href: "/buyer/submissions",
              icon: "rate_review",
              label: t("reviewSubmissions"),
              desc: t("pendingCount", { n: formatNumber(pendingSubmissions, locale) }),
            },
            {
              href: "/buyer/coins",
              icon: "toll",
              label: t("purchaseCoins"),
              desc: t("topUp"),
            },
          ].map((a) => (
            <Link
              key={a.href}
              href={a.href}
              className="flex items-center gap-3 p-4 hover:bg-background/60 transition-colors"
            >
              <div className="w-9 h-9 rounded-lg bg-secondary/10 flex items-center justify-center text-secondary shrink-0">
                <NamedIcon name={a.icon} className="text-secondary text-xl" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-semibold text-primary text-sm">{a.label}</p>
                <p className="text-xs text-primary/70 truncate">{a.desc}</p>
              </div>
              <MdChevronRight className="text-xl" />
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}



