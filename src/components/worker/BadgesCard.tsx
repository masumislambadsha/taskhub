import { getLocale, getTranslations } from "next-intl/server";
import { formatNumber, formatWeek } from "@/lib/format";
import type { Locale } from "@/i18n/config";
import CardPlaceholder from "@/components/shared/CardPlaceholder";
import { badgesFor, weeklyFor } from "@/lib/dashboard-cards";

/** Holds the space of the card while the server is still reading it (same heights as the loaded card). */
export async function BadgesCardFallback() {
  const t = await getTranslations("badgesCard");
  return <CardPlaceholder label={t("label")} className="min-h-[524px] sm:min-h-[368px]" />;
}

/** The worker's badges and longest streak, and this week's top earners with their own rank. Rendered on the server. */
export default async function BadgesCard({ userId }: { userId: string }) {
  const [t, localeName, badges, weekly] = await Promise.all([getTranslations("badgesCard"), getLocale(), badgesFor(userId).catch(() => null), weeklyFor(userId).catch(() => null)]);
  const locale = localeName as Locale;
  const n = (v: number) => formatNumber(v, locale);
  if (!badges && !weekly) return null;
  return (
    <section className="bg-white rounded-xl border border-primary/5 shadow-sm p-5 space-y-5" aria-label={t("label")}>
      {badges && (
        <div>
          <h2 className="font-headline text-lg font-bold text-primary">
            {t("badges")} <span className="text-sm font-normal text-primary/70">{t("streak", { count: badges.streak.longest, n: n(badges.streak.longest) })}</span>
          </h2>
          <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-2">
            {badges.badges.map((b) => (
              <li key={b.id} className={`rounded-lg border px-3 py-2 text-sm ${b.earned ? "border-emerald-300 bg-emerald-50 text-emerald-900" : "border-primary/10 text-primary/70"}`}>
                <span className="font-semibold">{b.earned ? "✓ " : ""}{t.has(`items.${b.id}.name`) ? t(`items.${b.id}.name`) : b.name}</span>
                <span className="block text-xs">{t.has(`items.${b.id}.description`) ? t(`items.${b.id}.description`) : b.description}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {weekly && (
        <div>
          <h2 className="font-headline text-lg font-bold text-primary">
            {t("top")} <span className="text-sm font-normal text-primary/70">{formatWeek(weekly.weekKey, locale)}</span>
          </h2>
          {weekly.top.length === 0 ? (
            <p className="text-sm text-primary/70 mt-1">{t("noOne")}</p>
          ) : (
            <ol className="mt-2 text-sm divide-y divide-primary/5">
              {weekly.top.map((e) => (
                <li key={e.rank} className="flex justify-between py-1.5 text-primary">
                  <span>
                    {n(e.rank)}. {e.name}
                  </span>
                  <span className="text-primary/70">{t("coins", { n: n(e.coins) })}</span>
                </li>
              ))}
            </ol>
          )}
          {weekly.you !== undefined && (
            <p className="text-xs text-primary/70 mt-2">
              {weekly.you ? t("yourRank", { rank: n(weekly.you.rank), total: n(weekly.qualified), coins: n(weekly.you.coins) }) : t("notOnBoard")}
            </p>
          )}
        </div>
      )}
    </section>
  );
}
