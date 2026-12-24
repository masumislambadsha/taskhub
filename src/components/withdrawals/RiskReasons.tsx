"use client";

import { useLocale, useTranslations } from "next-intl";
import type { IWithdrawal } from "@/types";
import { formatNumber } from "@/lib/format";
import { riskNumbers } from "@/lib/risk-numbers";
import type { Locale } from "@/i18n/config";

const COLOR = {
  review: "text-amber-700",
  hold: "text-orange-700",
  high: "text-red-700 font-semibold",
} as const;

/** The reasons an admin should look twice at a withdrawal, with its score. */
export default function RiskReasons({ withdrawal }: { withdrawal: IWithdrawal }) {
  const t = useTranslations("adminWithdrawals");
  const locale = useLocale() as Locale;
  const flags = withdrawal.riskFlags ?? [];
  if (!flags.length) return <p className="mt-1 text-[11px] text-primary/70">{t("noRiskFlags")}</p>;
  return (
    <div className="mt-1 space-y-0.5 max-w-[260px]">
      <p className="text-[11px] font-semibold text-primary/70">{t("riskScore", { score: formatNumber(withdrawal.riskScore ?? 0, locale) })}</p>
      {flags.map((f) => (
        <p key={f.code} className={`text-[11px] leading-snug ${COLOR[f.level]}`}>
          {t.has(`risk.${f.code}`) ? t(`risk.${f.code}`, Object.fromEntries(Object.entries(riskNumbers(f.message)).map(([k, v]) => [k, formatNumber(v, locale)]))) : f.message}
        </p>
      ))}
    </div>
  );
}
