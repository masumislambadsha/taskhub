import Link from "next/link";
import {
  MdAccountBalanceWallet,
  MdArrowForward,
  MdPayments,
} from "react-icons/md";
import { getAdminViewer } from "@/lib/admin-page";
import { booksWarning } from "@/lib/ledger/nightly-reconcile";
import { maskEmailFields } from "@/lib/privacy";
import { connectDB } from "@/lib/db";
import User from "@/models/User";
import Payment from "@/models/Payment";
import Withdrawal from "@/models/Withdrawal";
import StatCard from "@/components/shared/StatCard";
import Badge from "@/components/ui/Badge";
import { getLocale, getTranslations } from "next-intl/server";
import { formatDate, formatNumber } from "@/lib/format";
import type { Locale } from "@/i18n/config";

export default async function AdminDashboard() {
  const viewer = await getAdminViewer();
  const t = await getTranslations("adminDashboard");
  const locale = (await getLocale()) as Locale;
  const n = (v: number) => formatNumber(v, locale);
  await connectDB();

  const [
    totalWorkers,
    totalBuyers,
    recentUsers,
    recentWithdrawals,
    books,
  ] = await Promise.all([
    User.countDocuments({ role: "worker" }),
    User.countDocuments({ role: "buyer" }),
    User.find().sort("-createdAt").limit(5).select("-passwordHash").lean(),
    Withdrawal.find({ status: "pending" }).sort("-createdAt").limit(5).lean(),
    booksWarning(),
  ]);

  const coinsAgg = await User.aggregate([
    { $group: { _id: null, total: { $sum: "$coins" } } },
  ]);
  const paymentsAgg = await Payment.aggregate([
    { $match: { status: "success" } },
    { $group: { _id: null, total: { $sum: "$amount" } } },
  ]);

  const totalCoins = coinsAgg[0]?.total ?? 0;
  const totalRevenue = paymentsAgg[0]?.total ?? 0;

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

      {books && (
        <Link
          href="/admin/ledger"
          data-testid="books-warning"
          className={`block rounded-xl border px-4 py-3 text-sm font-semibold ${
            books.kind === "mismatch" ? "border-red-300 bg-red-50 text-red-800" : "border-amber-300 bg-amber-50 text-amber-900"
          }`}
        >
          {books.kind === "mismatch"
            ? t("booksMismatch", { count: books.mismatches })
            : t("booksStale", { date: formatDate(books.checkedAt, locale) })}
        </Link>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label={t("workers")} value={n(totalWorkers)} icon="group" />
        <StatCard
          label={t("buyers")}
          value={n(totalBuyers)}
          icon="business_center"
        />
        <StatCard
          label={t("coins")}
          value={n(totalCoins)}
          icon="toll"
        />
        <StatCard
          label={t("revenue")}
          value={`$${formatNumber(Math.round(totalRevenue), locale)}`}
          icon="payments"
          accent
        />
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        
        <div className="bg-white rounded-xl border border-primary/5 shadow-sm overflow-hidden">
          <div className="px-4 sm:px-6 py-4 border-b border-primary/5 flex items-center justify-between">
            <h2 className="font-bold text-primary">{t("recentUsers")}</h2>
            <a
              href="/admin/users"
              className="text-xs text-secondary hover:underline flex items-center gap-1"
            >
              {t("viewAll")}
              <MdArrowForward className="text-base" />
            </a>
          </div>
          <div className="divide-y divide-primary/5">
            {maskEmailFields(recentUsers, ["email"], viewer).map((u) => (
              <div
                key={String(u._id)}
                className="px-4 sm:px-6 py-3 flex items-center gap-3"
              >
                
                <div className="w-8 h-8 rounded-full bg-secondary/10 flex items-center justify-center shrink-0 text-secondary font-bold text-sm">
                  {u.name?.[0]?.toUpperCase()}
                </div>
                
                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-primary text-sm truncate">
                    {u.name}
                  </p>
                  <p className="text-xs text-primary/70 truncate">{u.email}</p>
                </div>
                
                <div className="flex flex-col items-end gap-1 shrink-0">
                  <Badge status={u.role} />
                  <span className="text-[10px] text-primary/70">
                    {formatDate(u.createdAt, locale)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>

        
        <div className="bg-white rounded-xl border border-primary/5 shadow-sm overflow-hidden">
          <div className="px-4 sm:px-6 py-4 border-b border-primary/5 flex items-center justify-between">
            <h2 className="font-bold text-primary">{t("pending")}</h2>
            <a
              href="/admin/withdrawals"
              className="text-xs text-secondary hover:underline flex items-center gap-1"
            >
              {t("viewAll")}
              <MdArrowForward className="text-base" />
            </a>
          </div>
          {recentWithdrawals.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 gap-2">
              <MdAccountBalanceWallet className="text-5xl text-primary/20 block mb-2 mx-auto" />
              <p className="text-primary/70 text-sm">{t("none")}</p>
            </div>
          ) : (
            <div className="divide-y divide-primary/5">
              {recentWithdrawals.map((w) => (
                <div
                  key={String(w._id)}
                  className="px-4 sm:px-6 py-3 flex items-center gap-3"
                >
                  
                  <div className="w-8 h-8 rounded-full bg-secondary/10 flex items-center justify-center shrink-0">
                    <MdPayments className="text-base text-secondary" />
                  </div>
                  
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold text-primary text-sm truncate">
                      {w.workerName}
                    </p>
                    <p className="text-xs text-primary/70">
                      {t("withdrawal", { coins: n(w.coinRequested), amount: n(w.amount) })}
                    </p>
                  </div>
                  
                  <div className="shrink-0">
                    <Badge status={w.status} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
