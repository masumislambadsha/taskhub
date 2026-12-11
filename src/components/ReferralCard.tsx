"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import axios from "axios";
import { useLocale, useTranslations } from "next-intl";
import { formatNumber } from "@/lib/format";
import type { Locale } from "@/i18n/config";
import CardPlaceholder from "@/components/shared/CardPlaceholder";

interface Data {
  code: string;
  link: string;
  invited: number;
  qualified: number;
  paid: number;
  coinsEarned: number;
  rules: { rewardCoins: number; workerApprovals?: number; workerNeeds: string; buyerNeeds: string; holdDays: number };
}

/** The user's invitation link and what it has earned. */
export default function ReferralCard() {
  const t = useTranslations("referral");
  const locale = useLocale() as Locale;
  const n = (v: number) => formatNumber(v, locale);
  const { data, isPending } = useQuery<Data>({ queryKey: ["referrals"], queryFn: () => axios.get("/api/v1/user/referrals").then((r) => r.data), staleTime: 60_000 });
  const [copied, setCopied] = useState(false);
  if (isPending) return <CardPlaceholder label={t("label")} className="min-h-[276px] sm:min-h-[212px]" />;
  if (!data) return null;
  async function copy() {
    try {
      await navigator.clipboard.writeText(data!.link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // clipboard blocked: the link is shown anyway
    }
  }
  return (
    <section className="bg-white rounded-xl border border-primary/5 shadow-sm p-5 space-y-3" aria-label={t("label")}>
      <h2 className="font-headline text-lg font-bold text-primary">{t("title", { coins: n(data.rules.rewardCoins) })}</h2>
      <div className="flex gap-2 items-center flex-wrap">
        <code className="text-xs bg-background rounded px-2 py-1 break-all">{data.link}</code>
        <button onClick={copy} className="px-3 py-1.5 rounded-lg border border-primary/20 text-sm text-primary hover:border-secondary">
          {copied ? t("copied") : t("copy")}
        </button>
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
