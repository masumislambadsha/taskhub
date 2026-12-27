import { getLocale, getTranslations } from "next-intl/server";
import { formatDate, formatNumber } from "@/lib/format";
import type { Locale } from "@/i18n/config";
import CardPlaceholder from "@/components/shared/CardPlaceholder";
import { earningLimitsFor, trustFor } from "@/lib/dashboard-cards";
import { levelName as nameOfLevel, type TrustComponents } from "@/lib/trust";
import TrustHistory from "./TrustHistory";

const PARTS: Array<[keyof TrustComponents, number]> = [
  ["approvalRate", 40],
  ["volume", 15],
  ["accountAge", 10],
  ["verified", 10],
  ["disputes", 10],
  ["fraud", 15],
];

/** Holds the space of the card while the server is still reading it (same heights as the loaded card). */
export function TrustCardFallback({ label }: { label: string }) {
  return <CardPlaceholder label={label} className="min-h-[800px] sm:min-h-[542px]" />;
}

/** The worker's level and score, with every component, and what would move them up. Rendered on the server. */
export default async function TrustCard({ userId }: { userId: string }) {
  const locale = (await getLocale()) as Locale;
  const [t, data, limits] = await Promise.all([getTranslations("trustCard"), trustFor(userId, locale).catch(() => null), earningLimitsFor(userId).catch(() => null)]);
  const n = (v: number) => formatNumber(v, locale);
  const levelName = (name: string) => (t.has(`levels.${name}`) ? t(`levels.${name}`) : name);
  if (!data) return null;
  const history = data.history.map((h) => ({
    t: h.at.getTime(),
    score: h.score,
    day: formatDate(h.at, locale, { dateStyle: undefined, day: "numeric", month: "short" }),
    scoreText: n(h.score),
    level: levelName(nameOfLevel(h.level as 0 | 1 | 2 | 3)),
  }));

  return (
    <section className="bg-white rounded-xl border border-primary/5 shadow-sm p-5 space-y-4" aria-label={t("label")}>
      <div className="flex items-baseline justify-between gap-3 flex-wrap">
        <h2 className="font-headline text-lg font-bold text-primary">
          {t("level", { name: levelName(data.levelName) })} <span className="text-primary/70 font-normal">({n(data.score)}/{n(100)})</span>
        </h2>
        <p className="text-xs text-primary/70">
          {data.levels.map((l) => `${levelName(l.name)} ${n(l.min)}+`).join(" · ")}
        </p>
      </div>
      <ul className="text-sm text-primary/70 space-y-1">
        {data.explanation.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
      {history.length < 2 ? (
        <p className="text-xs text-primary/70">{t("history.empty")}</p>
      ) : (
        <TrustHistory
          points={history}
          limits={data.levels.filter((l) => l.min > 0).map((l) => ({ min: l.min, label: `${levelName(l.name)} ${n(l.min)}` }))}
          texts={{ title: t("history.title"), table: t("history.table"), date: t("history.date"), score: t("history.score"), level: t("history.level") }}
        />
      )}
      {limits && (
        <div>
          <div className="flex justify-between gap-3 text-sm text-primary/70">
            <span>{t("limit")}</span>
            <span className="shrink-0">
              {t("usage", { used: n(limits.used), cap: n(limits.cap) })}
            </span>
          </div>
          <div className="h-1.5 rounded-full bg-primary/10 mt-1">
            <div className="h-full rounded-full bg-amber-500" style={{ width: `${Math.min(100, (limits.used / limits.cap) * 100)}%` }} />
          </div>
          <p className="text-xs text-primary/70 mt-1">
            {limits.remaining > 0 ? t("left", { n: n(limits.remaining) }) : t("reached")}
          </p>
        </div>
      )}
      <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 text-sm">
        {PARTS.map(([key, max]) => (
          <div key={key} className="grid grid-cols-[1fr_auto] text-primary/70">
            <dt>{t(`parts.${key}`)}</dt>
            <dd>
              {n(data.components[key])} / {n(max)}
            </dd>
            <dd aria-hidden="true" className="col-span-2 h-1.5 rounded-full bg-primary/10 mt-1">
              <div className="h-full rounded-full bg-secondary" style={{ width: `${Math.min(100, (data.components[key] / max) * 100)}%` }} />
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
