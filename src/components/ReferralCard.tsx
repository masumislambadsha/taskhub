import { getLocale, getTranslations } from "next-intl/server";
import { formatNumber } from "@/lib/format";
import type { Locale } from "@/i18n/config";
import CardPlaceholder from "@/components/shared/CardPlaceholder";
import ReferralCopyButton from "@/components/ReferralCopyButton";
import { referralsFor } from "@/lib/dashboard-cards";

/** Holds the space of the card while the server is still reading it (same heights as the loaded card). */
export async function ReferralCardFallback() {
  const t = await getTranslations("referral");
  return <CardPlaceholder label={t("label")} className="min-h-[276px] sm:min-h-[212px]" />;
}

/** The user's invitation link and what it has earned. Rendered on the server; only the copy button is client code. */
export default async function ReferralCard({ userId }: { userId: string }) {
  const [t, localeName, data] = await Promise.all([getTranslations("referral"), getLocale(), referralsFor(userId).catch(() => null)]);
  const n = (v: number) => formatNumber(v, localeName as Locale);
  if (!data) return null;
  return (
    <section className="bg-white rounded-xl border border-primary/5 shadow-sm p-5 space-y-3" aria-label={t("label")}>
      <h2 className="font-headline text-lg font-bold text-primary">{t("title", { coins: n(data.rules.rewardCoins) })}</h2>
      <div className="flex gap-2 items-center flex-wrap">
        <code className="text-xs bg-background rounded px-2 py-1 break-all">{data.link}</code>
        <ReferralCopyButton link={data.link} copy={t("copy")} copied={t("copied")} />
      </div>
      <p className="text-xs text-primary/70">
        {t("rules", { coins: n(data.rules.rewardCoins), worker: data.rules.workerApprovals !== undefined ? t("workerNeeds", { n: n(data.rules.workerApprovals) }) : data.rules.workerNeeds, buyer: t("buyerNeeds"), days: n(data.rules.holdDays) })}
      </p>
      <dl className="grid grid-cols-3 gap-3 text-center text-sm">
        <div>
          <dt className="text-primary/70">{t("invited")}</dt>
          <dd className="font-semibold text-primary">{n(data.invited)}</dd>
        </div>
        <div>
          <dt className="text-primary/70">{t("qualified")}</dt>
          <dd className="font-semibold text-primary">{n(data.qualified)}</dd>
        </div>
        <div>
          <dt className="text-primary/70">{t("earned")}</dt>
          <dd className="font-semibold text-primary">{n(data.coinsEarned)}</dd>
        </div>
      </dl>
    </section>
  );
}
