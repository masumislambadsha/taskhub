import Link from "next/link";
import { getTranslations } from "next-intl/server";
import CountUp from "@/components/ui/CountUp";
import { COIN_PACKAGES } from "@/lib/constants";

/** The packages of the buyer's "Purchase Coins" page. A visitor who is not signed in lands on the sign-in page. */
export default async function CoinPackageCards() {
  const t = await getTranslations("buyerCoins");
  return (
    <div className="grid grid-cols-2 gap-4">
      {COIN_PACKAGES.map((p) => (
        <Link
          key={p.id}
          href="/buyer/coins"
          prefetch={false}
          data-gsap="coin-card"
          className="group block p-5 rounded-xl border border-primary/10 bg-white text-center transition-all duration-200 hover:bg-primary hover:border-primary hover:shadow-xl"
        >
          <div className="text-xs font-bold uppercase tracking-wider mb-2 text-primary/70 group-hover:text-mint transition-colors">
            {t(`packages.${p.id}`)}
          </div>
          <div className="text-2xl font-bold font-headline text-primary group-hover:text-white transition-colors">
            <CountUp value={p.coins} />
          </div>
          <div className="text-xs mb-3 text-primary/70 group-hover:text-white/70 transition-colors">{t("coins")}</div>
          <div className="text-lg font-bold text-secondary group-hover:text-mint transition-colors">
            $<CountUp value={p.price} />
          </div>
        </Link>
      ))}
    </div>
  );
}
