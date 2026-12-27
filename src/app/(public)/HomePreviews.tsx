import { getLocale, getTranslations } from "next-intl/server";
import { MdAssignment, MdDashboard, MdPayments, MdPerson, MdSearch, MdToll } from "react-icons/md";
import CountUp from "@/components/ui/CountUp";
import { coinsToUsdWithdraw } from "@/lib/coins";
import { formatNumber, formatUsd } from "@/lib/format";
import type { Locale } from "@/i18n/config";

/** A drawing of the worker's screen with made-up values. It is a picture, so screen readers skip it. */
export async function DashboardPreview() {
  const t = await getTranslations("landing.demo");
  const locale = (await getLocale()) as Locale;
  const n = (v: number) => formatNumber(v, locale);
  return (
    <div aria-hidden="true" className="relative bg-white rounded-xl shadow-2xl overflow-hidden border border-primary/5 aspect-[4/3] flex">
      <div className="w-16 sm:w-20 bg-primary h-full flex flex-col items-center py-6 gap-6">
        <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-lg bg-white/20 flex items-center justify-center">
          <span className="text-white text-xs font-bold">T</span>
        </div>
        <div className="space-y-4">
          <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-white/40 flex items-center justify-center">
            <MdDashboard className="text-white text-sm" />
          </div>
          <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-white/10 flex items-center justify-center">
            <MdSearch className="text-white/70 text-sm" />
          </div>
          <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-white/10 flex items-center justify-center">
            <MdAssignment className="text-white/70 text-sm" />
          </div>
        </div>
      </div>

      <div className="flex-1 min-w-0 p-4 sm:p-6 bg-slate-50 flex flex-col gap-3 sm:gap-4">
        <div className="flex justify-between items-center gap-2">
          <div className="min-w-0">
            <p className="text-xs text-slate-500">{t("greeting")}</p>
            <p className="text-sm font-semibold text-primary truncate">{t("name")}</p>
          </div>
          <div className="flex items-center gap-1.5 bg-amber-50 border border-amber-200 px-2 sm:px-4 py-1.5 rounded-full">
            <MdToll className="text-sm text-amber-500" />
            <span className="text-sm font-bold text-amber-700">{n(1240)}</span>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:gap-3">
          <div className="bg-white rounded-lg p-2 sm:p-3 shadow-sm border border-primary/5">
            <p className="text-xs text-slate-500 mb-1">{t("done")}</p>
            <p className="text-lg sm:text-xl font-bold text-primary">{n(38)}</p>
            <p className="text-xs text-green-700 mt-0.5">{t("week", { n: n(4) })}</p>
          </div>
          <div className="bg-white rounded-lg p-2 sm:p-3 shadow-sm border border-primary/5">
            <p className="text-xs text-slate-500 mb-1">{t("earned")}</p>
            <p className="text-lg sm:text-xl font-bold text-secondary">
              {n(620)} <span className="text-xs font-normal text-slate-500">{t("coins")}</span>
            </p>
            <p className="text-xs text-slate-500 mt-0.5">≈ {formatUsd(coinsToUsdWithdraw(620), locale)}</p>
          </div>
        </div>

        <div className="bg-white rounded-lg p-2 sm:p-3 shadow-sm border-l-4 border-secondary">
          <div className="flex items-start justify-between mb-2">
            <p className="text-xs font-semibold text-primary">{t("task")}</p>
            <span className="text-xs bg-secondary/10 text-secondary px-2 py-0.5 rounded-full whitespace-nowrap ml-2">
              {t("reward", { n: n(20) })}
            </span>
          </div>
          <p className="hidden sm:block text-xs text-slate-500 mb-3">{t("proof")}</p>
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-slate-500">{t("slots", { left: n(2), all: n(50) })}</span>
            <span className="text-xs bg-secondary text-white px-4 py-1 rounded-full whitespace-nowrap">{t("start")}</span>
          </div>
        </div>

        {/* The next task in the list. A phone has no room for it. */}
        <div className="hidden sm:block bg-white rounded-lg p-3 shadow-sm border-l-4 border-secondary/40">
          <div className="flex items-start justify-between mb-2">
            <p className="text-xs font-semibold text-primary">{t("jobs.audio")}</p>
            <span className="text-xs bg-secondary/10 text-secondary px-2 py-0.5 rounded-full whitespace-nowrap ml-2">
              {t("reward", { n: n(16) })}
            </span>
          </div>
          <span className="text-xs text-slate-500">{t("slots", { left: n(8), all: n(10) })}</span>
        </div>
      </div>
    </div>
  );
}

const JOBS = [
  { key: "label", usd: 1.2, status: "approved" },
  { key: "sentiment", usd: 2.5, status: "approved" },
  { key: "audio", usd: 0.8, status: "pending" },
] as const;

/** The earnings card next to "Empowering talent": also a drawing with made-up values. */
export async function EarningsPreview() {
  const t = await getTranslations("landing");
  const ts = await getTranslations("status");
  const tl = await getTranslations("trustCard.levels");
  const locale = (await getLocale()) as Locale;
  return (
    <div aria-hidden="true" className="space-y-5 sm:space-y-6">
      <div className="absolute top-0 right-0 p-8">
        <MdPayments className="text-accent text-6xl opacity-10" />
      </div>
      <div className="flex items-center gap-3 sm:gap-4">
        <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-full bg-secondary/10 flex items-center justify-center shrink-0">
          <MdPerson className="text-secondary" />
        </div>
        <div className="min-w-0">
          <div className="font-bold text-primary text-sm">{t("demo.worker")}</div>
          <div className="text-xs text-primary/70">{t("demo.level", { level: tl("Trusted") })}</div>
        </div>
        <span className="ml-auto text-xs font-bold px-2 py-1 bg-green-50 text-green-800 rounded-full shrink-0">{ts("active")}</span>
      </div>
      <div className="space-y-3">
        {JOBS.map((j) => (
          <div key={j.key} className="flex items-center justify-between text-sm gap-2">
            <span className="text-primary/70 truncate min-w-0">{t(`demo.jobs.${j.key}`)}</span>
            <div className="flex items-center gap-2 shrink-0">
              <span className="font-bold text-primary">{formatUsd(j.usd, locale)}</span>
              <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${j.status === "approved" ? "bg-green-50 text-green-800" : "bg-amber-50 text-amber-700"}`}>
                {ts(j.status)}
              </span>
            </div>
          </div>
        ))}
      </div>
      <div className="pt-4 border-t border-primary/10 flex justify-between items-center gap-2">
        <span className="text-sm font-bold text-primary">{t("earnWeek")}</span>
        <span className="text-xl sm:text-2xl font-bold text-secondary shrink-0">
          $<CountUp value={24.5} decimals={2} />
        </span>
      </div>
    </div>
  );
}
