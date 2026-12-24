import {
  MdArrowForward,
  MdAssignment,
  MdChevronRight,
  MdPayments,
  MdPerson,
  MdSearch,
  MdToll,
} from "react-icons/md";
import { auth } from "@/lib/auth";
import { getLocale, getTranslations } from "next-intl/server";
import { formatDate, formatNumber, formatUsd } from "@/lib/format";
import type { Locale } from "@/i18n/config";
import { connectDB } from "@/lib/db";
import Submission from "@/models/Submission";
import mongoose from "mongoose";
import { coinsToUsdWithdraw } from "@/lib/coins";
import { format, subDays, startOfDay } from "date-fns";
import Link from "next/link";
import Badge from "@/components/ui/Badge";
import StatCard from "@/components/shared/StatCard";
import { MIN_WITHDRAWAL_COINS } from "@/lib/constants";
import { Suspense } from "react";
import TrustCard, { TrustCardFallback } from "@/components/worker/TrustCard";
import RecommendedTasks, { RecommendedTasksFallback } from "@/components/worker/RecommendedTasks";
import BadgesCard, { BadgesCardFallback } from "@/components/worker/BadgesCard";
import ReferralCard, { ReferralCardFallback } from "@/components/ReferralCard";

export default async function WorkerDashboard() {
  const session = await auth();
  const [t, trust, recommended, badges, referral] = await Promise.all([
    getTranslations("dashboard.worker"),
    getTranslations("trustCard"),
    getTranslations("recommended"),
    getTranslations("badgesCard"),
    getTranslations("referral"),
  ]);
  const locale = (await getLocale()) as Locale;
  await connectDB();

  const workerId = new mongoose.Types.ObjectId(session!.user.id);

  // All three groups of queries are started together (one round trip to MongoDB, not three in a row).
  const sevenDaysAgo = startOfDay(subDays(new Date(), 6));
  const stage1 = Promise.all([
    Submission.countDocuments({ workerId: session!.user.id }),
    Submission.countDocuments({
      workerId: session!.user.id,
      status: "pending",
    }),
    Submission.countDocuments({
      workerId: session!.user.id,
      status: "approved",
    }),
    Submission.countDocuments({
      workerId: session!.user.id,
      status: "rejected",
    }),
  ]);

  const stage2 = Promise.all([
      Submission.aggregate([
        { $match: { workerId, status: "approved" } },
        { $group: { _id: null, total: { $sum: "$payableAmount" } } },
      ]),
      Submission.aggregate([
        { $match: { workerId, status: "pending" } },
        { $group: { _id: null, total: { $sum: "$payableAmount" } } },
      ]),
      Submission.find({ workerId: session!.user.id })
        .sort("-createdAt")
        .limit(6)
        .lean(),
    ]);


  const stage3 = Promise.resolve(Submission.aggregate([
    {
      $match: {
        workerId,
        status: "approved",
        updatedAt: { $gte: sevenDaysAgo },
      },
    },
    {
      $group: {
        _id: { $dateToString: { format: "%Y-%m-%d", date: "$updatedAt" } },
        coins: { $sum: "$payableAmount" },
      },
    },
    { $sort: { _id: 1 } },
  ]));
  const [[total, pending, approved, rejected], [earningsAgg, pendingEarningsAgg, recentSubmissions], dailyEarnings] =
    await Promise.all([stage1, stage2, stage3]);
  const totalEarnings = earningsAgg[0]?.total ?? 0;
  const pendingEarnings = pendingEarningsAgg[0]?.total ?? 0;
  const coins = session!.user.coins;
  const usd = formatUsd(coinsToUsdWithdraw(coins), locale);
  const approvalRate = total > 0 ? Math.round((approved / total) * 100) : 0;

  
  const earningsMap: Record<string, number> = {};
  for (let i = 6; i >= 0; i--) {
    const key = format(subDays(new Date(), i), "yyyy-MM-dd");
    earningsMap[key] = 0;
  }
  dailyEarnings.forEach((d) => {
    earningsMap[d._id] = d.coins;
  });
  const chartData = Object.entries(earningsMap).map(([date, coins]) => ({
    label: formatDate(new Date(date + "T12:00:00+06:00"), locale, { dateStyle: undefined, weekday: "short" }),
    coins,
  }));
  const maxCoins = Math.max(...chartData.map((d) => d.coins), 1);

  const canWithdraw = coins >= MIN_WITHDRAWAL_COINS;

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
          href="/worker/tasks"
          className="flex items-center gap-2 bg-primary text-white px-5 py-2.5 rounded-xl font-semibold text-sm hover:bg-primary/90 transition-colors w-full sm:w-auto"
        >
          <MdSearch className="text-sm" />
          {t("browseTasks")}
        </Link>
      </div>

      {/* Each card is read on the server and streamed in; the fallback has the loaded card's height (#131). */}
      <Suspense fallback={<TrustCardFallback label={trust("label")} />}>
        <TrustCard userId={session!.user.id} />
      </Suspense>
      <Suspense fallback={<RecommendedTasksFallback label={recommended("label")} />}>
        <RecommendedTasks userId={session!.user.id} />
      </Suspense>
      <Suspense fallback={<BadgesCardFallback label={badges("label")} />}>
        <BadgesCard userId={session!.user.id} />
      </Suspense>
      <Suspense fallback={<ReferralCardFallback label={referral("label")} />}>
        <ReferralCard userId={session!.user.id} />
      </Suspense>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label={t("totalSubmissions")} value={total} icon="assignment" />
        <StatCard label={t("approved")} value={approved} icon="check_circle" />
        <StatCard label={t("pendingReview")} value={pending} icon="pending" />
        <StatCard
          label={t("availableCoins")}
          value={coins}
          icon="toll"
          sub={`≈ ${usd}`}
          accent
        />
      </div>

      
      <div className="grid lg:grid-cols-3 gap-6">
        
        <div className="lg:col-span-2 bg-white rounded-xl border border-primary/5 shadow-sm p-4 sm:p-6 overflow-hidden">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h2 className="font-bold text-primary">{t("earningsWeek")}</h2>
              <p className="text-xs text-primary/70 mt-0.5">
                {t("perDay")}
              </p>
            </div>
            <span className="text-2xl font-headline font-bold text-secondary">
              +{t.rich("coinsTotal", { n: chartData.reduce((s, d) => s + d.coins, 0), small: (text) => <span className="text-sm font-normal text-primary/70">{text}</span> })}
            </span>
          </div>
          <div className="flex items-end gap-2 h-32">
            {chartData.map((d) => (
              <div
                key={d.label}
                className="flex-1 flex flex-col items-center gap-1"
              >
                <span className="text-[10px] text-secondary font-bold">
                  {d.coins > 0 ? formatNumber(d.coins, locale) : ""}
                </span>
                <div
                  className="w-full rounded-t-md bg-secondary/10 relative overflow-hidden"
                  style={{ height: "80px" }}
                >
                  <div
                    className="absolute bottom-0 w-full bg-secondary rounded-t-md transition-all"
                    style={{ height: `${(d.coins / maxCoins) * 100}%` }}
                  />
                </div>
                <span className="text-[10px] text-primary/70 font-medium">
                  {d.label}
                </span>
              </div>
            ))}
          </div>
        </div>

        
        <div className="bg-white rounded-xl border border-primary/5 shadow-sm p-4 sm:p-6 flex flex-col gap-5">
          <h2 className="font-bold text-primary">{t("performance")}</h2>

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
            <div className="bg-amber-50 rounded-lg p-3 text-center">
              <p className="text-xl font-headline font-bold text-amber-700">
                {formatNumber(totalEarnings, locale)}
              </p>
              <p className="text-[10px] uppercase tracking-wider text-amber-700 font-bold mt-0.5">
                {t("lifetimeCoins")}
              </p>
            </div>
            <div className="bg-blue-50 rounded-lg p-3 text-center">
              <p className="text-xl font-headline font-bold text-blue-700">
                {formatNumber(pendingEarnings, locale)}
              </p>
              <p className="text-[10px] uppercase tracking-wider text-blue-700 font-bold mt-0.5">
                {t("pendingCoins")}
              </p>
            </div>
            <div className="bg-red-50 rounded-lg p-3 text-center">
              <p className="text-xl font-headline font-bold text-red-700">
                {formatNumber(rejected, locale)}
              </p>
              <p className="text-[10px] uppercase tracking-wider text-red-700 font-bold mt-0.5">
                {t("rejected")}
              </p>
            </div>
            <div className="bg-secondary/5 rounded-lg p-3 text-center">
              <p className="text-xl font-headline font-bold text-secondary">
                {formatUsd(coinsToUsdWithdraw(totalEarnings), locale)}
              </p>
              <p className="text-[10px] uppercase tracking-wider text-secondary font-bold mt-0.5">
                {t("totalUsd")}
              </p>
            </div>
          </div>
        </div>
      </div>

      
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        <div className="lg:col-span-2 min-w-0 bg-white rounded-xl border border-primary/5 shadow-sm">
          <div className="px-4 sm:px-6 py-4 border-b border-primary/5 flex items-center justify-between">
            <h2 className="font-bold text-primary">{t("recentSubmissions")}</h2>
            <Link
              href="/worker/submissions"
              className="text-xs text-secondary hover:underline"
            >
              {t("viewAll")}
            </Link>
          </div>
          {recentSubmissions.length === 0 ? (
            <div className="py-14 text-center">
              <MdAssignment className="text-4xl text-primary/20 block mb-3 mx-auto" />
              <p className="text-primary/70 text-sm">{t("noSubmissions")}</p>
              <Link
                href="/worker/tasks"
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
                  className="flex items-center justify-between gap-3 px-4 sm:px-6 py-3.5"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-primary text-sm truncate">
                      {s.taskTitle}
                    </p>
                    <p className="text-xs text-primary/70 mt-0.5">
                      {formatDate(s.createdAt, locale)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 sm:gap-3 shrink-0">
                    <span className="flex items-center gap-1 text-sm font-bold text-secondary">
                      <MdToll className="text-xs text-amber-500" />
                      {formatNumber(s.payableAmount, locale)}
                    </span>
                    <Badge status={s.status} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        
        <div className="space-y-4">
          
          {canWithdraw ? (
            <div className="bg-linear-to-br from-primary to-secondary text-white rounded-xl p-5">
              <p className="text-xs text-white/90 uppercase tracking-wider font-bold">
                {t("readyWithdraw")}
              </p>
              <p className="text-3xl font-headline font-bold mt-1">
                {t("coinsCount", { n: formatNumber(coins, locale) })}
              </p>
              <p className="text-white/90 text-xs mt-0.5">
                ≈ {usd}
              </p>
              <Link
                href="/worker/withdrawals"
                className="mt-4 flex items-center justify-center gap-2 bg-white/20 hover:bg-white/30 text-white py-2.5 rounded-lg text-sm font-semibold transition-colors"
              >
                {t("withdrawNow")}
                <MdArrowForward className="text-base" />
              </Link>
            </div>
          ) : (
            <div className="bg-amber-50 border border-amber-100 rounded-xl p-5">
              <p className="text-xs text-amber-700 uppercase tracking-wider font-bold">
                {t("progress")}
              </p>
              <p className="text-2xl font-headline font-bold text-amber-900 mt-1">
                {coins} / {MIN_WITHDRAWAL_COINS}
              </p>
              <div className="mt-3 h-2 bg-amber-200 rounded-full overflow-hidden">
                <div
                  className="h-full bg-amber-500 rounded-full"
                  style={{
                    width: `${Math.min((coins / MIN_WITHDRAWAL_COINS) * 100, 100)}%`,
                  }}
                />
              </div>
              <p className="text-amber-800 text-xs mt-2">
                {t("moreNeeded", { n: formatNumber(MIN_WITHDRAWAL_COINS - coins, locale) })}
              </p>
            </div>
          )}

          
          <div className="bg-white rounded-xl border border-primary/5 shadow-sm divide-y divide-primary/5 sm:divide-y-0 sm:grid sm:grid-cols-2 lg:grid-cols-1 lg:divide-y lg:divide-primary/5">
            {[
              {
                href: "/worker/tasks",
                icon: MdSearch,
                label: t("browseTasks"),
                desc: t("findWork"),
              },
              {
                href: "/worker/submissions",
                icon: MdAssignment,
                label: t("mySubmissions"),
                desc: t("pendingCount", { n: formatNumber(pending, locale) }),
              },
              {
                href: "/worker/earnings",
                icon: MdPayments,
                label: t("earningsPortal"),
                desc: t("totalEarned", { usd: formatUsd(coinsToUsdWithdraw(totalEarnings), locale) }),
              },
              {
                href: "/worker/profile",
                icon: MdPerson,
                label: t("myProfile"),
                desc: t("badgesStats"),
              },
            ].map((a) => {
              const Icon = a.icon;
              return (
                <Link
                  key={a.href}
                  href={a.href}
                  className="flex items-center gap-3 p-4 hover:bg-background/60 transition-colors"
                >
                  <div className="w-9 h-9 rounded-lg bg-secondary/10 flex items-center justify-center text-secondary shrink-0">
                    <Icon className="text-sm" />
                  </div>
                  <div className="min-w-0">
                    <p className="font-semibold text-primary text-sm">
                      {a.label}
                    </p>
                    <p className="text-xs text-primary/70 truncate">{a.desc}</p>
                  </div>
                  <MdChevronRight className="text-primary/20 ml-auto text-sm" />
                </Link>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
