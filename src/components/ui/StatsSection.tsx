import { getTranslations } from "next-intl/server";
import CountUp from "@/components/ui/CountUp";
import { LOCALES } from "@/i18n/config";
import { autoApproveAfterMs } from "@/lib/auto-approve";
import { disputeWindowMs } from "@/lib/dispute-window";

/** Rules of the marketplace that a visitor can rely on. They come from the code that applies them. */
export default async function StatsSection() {
  const t = await getTranslations("landing.numbers");
  const stats = [
    { key: "setAside", value: 100, suffix: "%" },
    { key: "review", value: Math.round(autoApproveAfterMs() / 3_600_000), suffix: t("hours") },
    { key: "dispute", value: Math.round(disputeWindowMs() / 86_400_000), suffix: t("days") },
    { key: "languages", value: LOCALES.length },
  ];
  return (
    <section className="bg-primary py-16 sm:py-20 lg:py-24 text-white overflow-hidden relative">
      <div className="absolute inset-0 opacity-10 pointer-events-none">
        <div className="absolute -left-20 -top-20 w-64 h-64 sm:w-96 sm:h-96 bg-secondary rounded-full blur-[120px]" />
        <div className="absolute -right-20 -bottom-20 w-64 h-64 sm:w-96 sm:h-96 bg-accent rounded-full blur-[120px]" />
      </div>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-8 sm:gap-10 lg:gap-12 text-center">
          {stats.map((s) => (
            <div key={s.key} data-gsap="stat" className="space-y-2">
              <div className="text-3xl sm:text-4xl lg:text-5xl font-headline font-extrabold leading-tight">
                <CountUp value={s.value} suffix={s.suffix} duration={2.5} className="tabular-nums" />
              </div>
              <div className="text-xs sm:text-sm font-semibold text-mint max-w-[14rem] mx-auto">{t(s.key)}</div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
