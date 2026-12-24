import {
  MdArrowForward,
  MdAssignmentTurnedIn,
  MdMonetizationOn,
  MdPayments,
  MdTaskAlt,
  MdToll,
} from "react-icons/md";
import { auth } from "@/lib/auth";
import { getLocale, getTranslations } from "next-intl/server";
import { formatDate, formatNumber } from "@/lib/format";
import type { Locale } from "@/i18n/config";
import { connectDB } from "@/lib/db";
import Submission from "@/models/Submission";
import mongoose from "mongoose";
import { coinsToUsdWithdraw } from "@/lib/coins";
import { levelName } from "@/lib/trust";
import { ensureTrustLevel } from "@/lib/trust-data";
import Link from "next/link";
import WorkerProfileClient from "./WorkerProfileClient";
import { Suspense } from "react";
import BadgesCard, { BadgesCardFallback } from "@/components/worker/BadgesCard";

export default async function WorkerProfilePage() {
  const session = await auth();
  const t = await getTranslations("workerProfile");
  const tl = await getTranslations("trustCard");
  const badges = await getTranslations("badgesCard");
  const locale = (await getLocale()) as Locale;
  const n = (v: number) => formatNumber(v, locale);
  await connectDB();

  const [totalApproved, totalSubmissions] = await Promise.all([
    Submission.countDocuments({
      workerId: session!.user.id,
      status: "approved",
    }),
    Submission.countDocuments({ workerId: session!.user.id }),
  ]);

  const earningsAgg = await Submission.aggregate([
    {
      $match: {
        workerId: new mongoose.Types.ObjectId(session!.user.id),
        status: "approved",
      },
    },
    { $group: { _id: null, total: { $sum: "$payableAmount" } } },
  ]);
  const totalCoins = earningsAgg[0]?.total ?? 0;

  const recentTasks = await Submission.find({
    workerId: session!.user.id,
    status: "approved",
  })
    .sort("-updatedAt")
    .limit(5)
    .lean();

  const level = tl(`levels.${levelName(await ensureTrustLevel(session!.user.id))}`);

  return (
    <div className="space-y-16">
      
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
        <WorkerProfileClient
          name={session!.user.name ?? ""}
          email={session!.user.email ?? ""}
          image={session!.user.image ?? null}
          level={level}
        />

        <div className="lg:col-span-8">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
            <div className="col-span-2 sm:col-span-1 bg-primary p-8 rounded-xl flex flex-col justify-between hover:bg-surface-container-lowest transition-all shadow-[0_24px_40px_-15px_rgba(11,30,38,0.06)] group">
              <MdTaskAlt className="text-mint text-3xl mb-4 group-hover:scale-110 transition-transform" />
              <div>
                <h3 className="font-headline text-3xl font-extrabold text-white">
                  {n(totalApproved)}
                </h3>
                <p className="font-label uppercase text-[10px] tracking-widest text-white/70 mt-1">
                  {t("approvedTasks")}
                </p>
              </div>
            </div>

            <div className="bg-primary p-8 rounded-xl flex flex-col justify-between shadow-[0_24px_40px_-15px_rgba(11,30,38,0.06)] group">
              <MdMonetizationOn className="text-mint text-3xl mb-4 group-hover:scale-110 transition-transform" />
              <div>
                <h3 className="font-headline text-3xl font-extrabold text-white">
                  {n(session!.user.coins)}
                </h3>
                <p className="font-label uppercase text-[10px] tracking-widest text-white/70 mt-1">
                  {t("currentCoins")}
                </p>
              </div>
            </div>

            <div className="bg-primary p-8 rounded-xl flex flex-col justify-between hover:bg-surface-container-lowest transition-all shadow-[0_24px_40px_-15px_rgba(11,30,38,0.06)] group">
              <MdPayments className="text-mint text-3xl mb-4 group-hover:scale-110 transition-transform" />
              <div>
                <h3 className="font-headline text-3xl font-extrabold text-white">
                  {n(coinsToUsdWithdraw(totalCoins))}
                </h3>
                <p className="font-label uppercase text-[10px] tracking-widest text-white/70 mt-1">
                  {t("totalEarned")}
                </p>
              </div>
            </div>

            <div className="col-span-2 sm:col-span-3 bg-surface-container-lowest py-4 sm:p-8 rounded-xl shadow-[0_24px_40px_-15px_rgba(11,30,38,0.06)] relative overflow-hidden">
              <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
                <div>
                  <h3 className="font-headline text-xl font-bold text-primary mb-2">
                    {t("portfolio")}
                  </h3>
                  <p className="font-body text-on-surface-variant text-sm max-w-md">
                    {t("portfolioLine", { total: n(totalSubmissions), approved: n(totalApproved), other: n(totalSubmissions - totalApproved) })}
                  </p>
                </div>
                <Link
                  href="/worker/submissions"
                  className="shrink-0 flex items-center gap-2 bg-secondary/10 text-secondary px-5 py-2.5 rounded-lg font-semibold text-sm hover:bg-secondary/20 transition-colors"
                >
                  {t("viewAll")}
                  <MdArrowForward className="text-base" />
                </Link>
              </div>
              <div className="absolute right-0 top-0 w-64 h-full bg-linear-to-l from-secondary-container/10 to-transparent pointer-events-none" />
            </div>
          </div>
        </div>
      </section>

      
      <Suspense fallback={<BadgesCardFallback label={badges("label")} />}>
        <BadgesCard userId={session!.user.id} />
      </Suspense>

      
      <section>
        <div className="flex items-center justify-between mb-5">
          <h2 className="font-headline text-xl font-bold text-primary">
            {t("recent")}
          </h2>
          <Link
            href="/worker/submissions"
            className="text-xs text-secondary font-semibold hover:underline flex items-center gap-1"
          >
            {t("viewAll")}
            <MdArrowForward className="text-base" />
          </Link>
        </div>

        <div className="bg-white rounded-xl border border-primary/5 shadow-sm overflow-hidden">
          {recentTasks.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-14 gap-3">
              <MdAssignmentTurnedIn className="text-primary/15 text-5xl" />
              <p className="text-primary/70 text-sm">{t("noApproved")}</p>
            </div>
          ) : (
            <div className="divide-y divide-primary/5">
              {recentTasks.map((s) => (
                <div
                  key={String(s._id)}
                  className="flex items-center gap-4 px-5 py-4 hover:bg-background/60 transition-colors"
                >
                  
                  <div className="w-10 h-10 rounded-full bg-secondary/10 flex items-center justify-center shrink-0">
                    <MdAssignmentTurnedIn className="text-secondary text-lg" />
                  </div>

                  
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-primary truncate">
                      {s.taskTitle}
                    </p>
                    <p className="text-xs text-primary/70 mt-0.5">
                      {t("by", { name: s.taskBuyerName })} · {formatDate(s.updatedAt as Date, locale)}
                    </p>
                  </div>

                  
                  <div className="text-right shrink-0">
                    <div className="flex items-center gap-1 justify-end">
                      <MdToll className="text-sm text-amber-500" />
                      <span className="text-sm font-extrabold text-primary">
                        {n(s.payableAmount)}
                      </span>
                    </div>
                    <p className="text-[10px] text-secondary font-semibold uppercase tracking-wider mt-0.5">
                      {t("approved")}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
