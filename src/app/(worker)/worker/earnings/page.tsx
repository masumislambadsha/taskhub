import { MdAccountBalanceWallet, MdArrowForward, MdSchedule, MdTaskAlt } from 'react-icons/md';
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import Submission from "@/models/Submission";
import Withdrawal from "@/models/Withdrawal";
import mongoose from "mongoose";
import { coinsToUsdWithdraw } from "@/lib/coins";
import { payoutMethodName } from "@/lib/payout-methods";
import { getLocale, getTranslations } from "next-intl/server";
import { formatDate, formatNumber, formatUsd } from "@/lib/format";
import type { Locale } from "@/i18n/config";
import Link from "next/link";
import Badge from "@/components/ui/Badge";
import RecentCoinActivity from "@/components/ui/RecentCoinActivity";

export default async function WorkerEarningsPage() {
  const session = await auth();
  const t = await getTranslations("workerEarnings");
  const tm = await getTranslations("payoutMethods");
  const locale = (await getLocale()) as Locale;
  const n = (v: number) => formatNumber(v, locale);
  await connectDB();

  const [approvedSubmissions, withdrawals] = await Promise.all([
    Submission.find({ workerId: session!.user.id, status: "approved" })
      .sort("-updatedAt")
      .lean(),
    Withdrawal.find({ workerId: session!.user.id }).sort("-createdAt").lean(),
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

  const pendingAgg = await Submission.aggregate([
    {
      $match: {
        workerId: new mongoose.Types.ObjectId(session!.user.id),
        status: "pending",
      },
    },
    { $group: { _id: null, total: { $sum: "$payableAmount" } } },
  ]);

  const totalEarned = earningsAgg[0]?.total ?? 0;
  const pendingCoins = pendingAgg[0]?.total ?? 0;
  const availableCoins = session!.user.coins;

  type TxItem = {
    id: string;
    type: "earning" | "withdrawal";
    title: string;
    ref: string;
    amount: number;
    status: string;
    date: string;
    positive: boolean;
  };

  const transactions: TxItem[] = [
    ...approvedSubmissions.map((s) => ({
      id: String(s._id),
      type: "earning" as const,
      title: s.taskTitle,
      ref: t("taskRef", { id: String(s._id).slice(-6).toUpperCase() }),
      amount: s.payableAmount,
      status: "approved",
      date: s.updatedAt as unknown as string,
      positive: true,
    })),
    ...withdrawals.map((w) => ({
      id: String(w._id),
      type: "withdrawal" as const,
      title: t("withdrawalVia", { system: payoutMethodName(tm, w.paymentSystem) }),
      ref: `WDR-${String(w._id).slice(-6).toUpperCase()}`,
      amount: w.coinRequested,
      status: w.status,
      date: w.createdAt as unknown as string,
      positive: false,
    })),
  ].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-headline text-2xl font-bold text-primary">
          {t("title")}
        </h1>
        <p className="text-primary/70 text-sm mt-1">
          {t("subtitle")}
        </p>
      </div>

      
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-primary text-white p-4 sm:p-6 rounded-xl shadow-sm relative overflow-hidden flex flex-col justify-between min-h-40">
          <div className="absolute -right-8 -top-8 w-48 h-48 bg-secondary/20 rounded-full blur-3xl" />
          <div className="z-10">
            <span className="text-[10px] uppercase tracking-widest text-white/70 font-bold">
              {t("available")}
            </span>
            <div className="mt-3 flex items-baseline gap-1.5">
              <h4 className="text-4xl font-headline font-bold">
                {n(availableCoins)}
              </h4>
              <span className="text-sm opacity-60">{t("coins")}</span>
            </div>
            <p className="text-white/70 text-xs mt-1">
              ≈ {formatUsd(coinsToUsdWithdraw(availableCoins), locale)}
            </p>
          </div>
          <Link
            href="/worker/withdrawals"
            className="z-10 mt-4 inline-flex items-center gap-2 bg-secondary text-white px-4 py-2 rounded-lg font-bold text-sm hover:bg-secondary/90 transition-colors w-fit"
          >
            {t("withdrawNow")}
            <MdArrowForward className="text-base" />
          </Link>
        </div>

        <div className="bg-white p-4 sm:p-6 rounded-xl shadow-sm border border-primary/5 flex flex-col justify-between min-h-40">
          <div>
            <span className="text-[10px] uppercase tracking-widest text-secondary font-bold">
              {t("pendingClearance")}
            </span>
            <div className="mt-3 flex items-baseline gap-1.5">
              <h4 className="text-4xl font-headline font-bold text-primary">
                {n(pendingCoins)}
              </h4>
              <span className="text-sm text-primary/70">{t("coins")}</span>
            </div>
            <p className="text-xs text-primary/70 mt-1 italic">
              {t("fromPending")}
            </p>
          </div>
          <div className="flex items-center gap-2 text-secondary font-semibold text-xs sm:text-sm mt-4">
            <MdSchedule style={{ fontSize: "16px" }} />
            {t("awaitingApproval")}
          </div>
        </div>

        <div className="bg-amber-50 p-4 sm:p-6 rounded-xl shadow-sm border border-amber-100 flex flex-col justify-between min-h-40">
          <div>
            <span className="text-[10px] uppercase tracking-widest text-amber-700 font-bold">
              {t("lifetime")}
            </span>
            <div className="mt-3 flex items-baseline gap-1.5">
              <h4 className="text-4xl font-headline font-bold text-amber-900">
                {n(totalEarned)}
              </h4>
              <span className="text-sm text-amber-800">{t("coins")}</span>
            </div>
            <div className="mt-3 h-1 bg-amber-200 rounded-full overflow-hidden">
              <div
                className="h-full bg-amber-500 rounded-full"
                style={{
                  width: `${Math.min((totalEarned / 10000) * 100, 100)}%`,
                }}
              />
            </div>
          </div>
          <p className="text-amber-800 text-sm mt-4">
            {t("usdTotal", { usd: n(coinsToUsdWithdraw(totalEarned)) })}
          </p>
        </div>
      </div>

      <RecentCoinActivity role="worker" />

      <div>
        <div className="mb-5">
          <h2 className="font-headline text-xl font-bold text-primary">
            {t("history")}
          </h2>
          <p className="text-primary/70 text-sm mt-1">
            {t("historyBody")}
          </p>
        </div>

        {transactions.length === 0 ? (
          <div className="bg-white rounded-xl border border-primary/5 shadow-sm p-10 text-center text-primary/70 text-sm">
            {t("none")}
          </div>
        ) : (
          <div className="space-y-3">
            {transactions.map((tx) => (
              <div
                key={tx.id}
                className="bg-white p-4 sm:p-5 rounded-xl shadow-sm border border-primary/5 hover:shadow-md hover:-translate-y-0.5 transition-all flex items-center gap-3 sm:gap-5"
              >
                <div
                  className={`h-9 w-9 sm:h-11 sm:w-11 rounded-full flex items-center justify-center shrink-0 ${
                    tx.type === "earning"
                      ? "bg-secondary/10 text-secondary"
                      : "bg-primary/10 text-primary"
                  }`}
                >
                  {tx.type === "earning" ? (
                    <MdTaskAlt className="text-base sm:text-xl" />
                  ) : (
                    <MdAccountBalanceWallet className="text-base sm:text-xl" />
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex justify-between items-start gap-2">
                    <div className="min-w-0">
                      <h5 className="font-bold text-primary text-sm truncate">
                        {tx.title}
                      </h5>
                      <p className="text-[10px] text-primary/70 uppercase tracking-wider mt-0.5">
                        {tx.ref}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <span
                        className={`font-bold font-headline text-sm ${tx.positive ? "text-secondary" : "text-red-700"}`}
                      >
                        {tx.positive ? "+" : "-"}
                        {n(tx.amount)} {t("coins")}
                      </span>
                      <div className="flex justify-end mt-1">
                        <Badge status={tx.status} />
                      </div>
                    </div>
                  </div>
                  <p className="text-xs text-primary/70 mt-1">
                    {formatDate(tx.date, locale)}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
