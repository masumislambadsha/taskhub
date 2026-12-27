import { getLocale, getTranslations } from "next-intl/server";
import CountUp from "@/components/ui/CountUp";
import { formatNumber } from "@/lib/format";
import { openTaskStats, type OpenTaskStats } from "@/lib/open-tasks";
import type { Locale } from "@/i18n/config";

/** What is open right now: real numbers from the task list, at most a minute old. */
export async function OpenTasksPanel() {
  const t = await getTranslations("landing.openPanel");
  const locale = (await getLocale()) as Locale;
  const n = (v: number) => formatNumber(v, locale);
  const stats: OpenTaskStats = await openTaskStats().catch(() => ({ open: 0, places: 0, newest: [] }));
  // Oldest on the left, like any chart over time.
  const rewards = [...stats.newest].reverse();
  const most = Math.max(...rewards, 1);
  return (
    <div className="bg-primary rounded-2xl p-5 sm:p-10 shadow-2xl overflow-hidden relative">
      <div className="absolute inset-0 bg-linear-to-br from-white/5 to-transparent" />
      <div className="relative space-y-4 sm:space-y-6">
        <h3 className="text-white/70 text-xs font-bold uppercase tracking-widest">{t("title")}</h3>
        <div className="h-36 sm:h-48 bg-white/5 rounded-xl border border-white/10 p-4 sm:p-6">
          {rewards.length > 0 ? (
            <div role="img" aria-label={t("rewardsList", { list: rewards.map(n).join(", ") })} className="h-full flex items-stretch gap-2">
              {rewards.map((coins, i) => (
                <div key={i} className="w-full h-full flex flex-col justify-end items-center gap-1">
                  <span className="text-xs font-bold text-white">{n(coins)}</span>
                  <div className={`w-full rounded-t ${coins === most ? "bg-secondary" : "bg-secondary/50"}`} style={{ height: `${Math.round((coins / most) * 75)}%` }} />
                </div>
              ))}
            </div>
          ) : (
            <p className="h-full flex items-center justify-center text-sm text-white/70 text-center">{t("none")}</p>
          )}
        </div>
        {rewards.length > 0 && <p className="text-xs text-white/70">{t("rewards")}</p>}
        <div className="grid grid-cols-2 gap-3 sm:gap-4">
          {(["open", "places"] as const).map((key) => (
            <div key={key} className="bg-white/5 p-3 sm:p-4 rounded-lg border border-white/10">
              <div className="text-xs text-white/70 mb-1">{t(key)}</div>
              <div className="text-lg sm:text-xl font-bold text-white">
                <CountUp value={stats[key]} />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
