"use client";
import iconMap from '@/lib/iconMap';
import { MdCategory, MdExpandMore, MdHelp, MdSupportAgent } from 'react-icons/md';
import { useState } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { formatNumber } from "@/lib/format";
import type { Locale } from "@/i18n/config";
import {
  BUYER_INITIAL_COINS,
  COIN_PACKAGES,
  COINS_PER_DOLLAR_BUY,
  COINS_PER_DOLLAR_WITHDRAW,
  MIN_WITHDRAWAL_COINS,
  WITHDRAWAL_CONFIRM_LINK_MS,
  WORKER_INITIAL_COINS,
} from "@/lib/constants";
import { DEFAULT_AUTO_APPROVE_AFTER_MS } from "@/lib/auto-approve";

// The text comes from messages/*.json (faqPage.categories and faqPage.items); the numbers in it come
// from the same settings the platform enforces (the admin's saved limits, else the constants), so the answers cannot drift from the rules.
const FAQ_CATEGORIES = [
  { key: "started", icon: "rocket_launch", color: "bg-blue-50 text-blue-700", items: ["account", "roles", "free", "countries", "role"] },
  { key: "workers", icon: "engineering", color: "bg-green-50 text-green-700", items: ["find", "withdraw", "rate", "limits", "rejected", "earn", "once", "improve"] },
  { key: "buyers", icon: "business_center", color: "bg-amber-50 text-amber-700", items: ["post", "buy", "rate", "review", "reject", "edit"] },
  { key: "payments", icon: "shield", color: "bg-purple-50 text-purple-700", items: ["secure", "long", "fees", "dispute", "refund"] },
];

export interface FaqLimits {
  dailyWithdrawal: number;
  weeklyWithdrawal: number;
  earningCaps: readonly number[];
}

export default function FaqClient({ limits }: { limits: FaqLimits }) {
  const t = useTranslations("faqPage");
  const locale = useLocale() as Locale;
  const n = (v: number) => formatNumber(v, locale);
  const low = COIN_PACKAGES[0];
  const high = COIN_PACKAGES[COIN_PACKAGES.length - 1];
  const params = {
    worker: n(WORKER_INITIAL_COINS),
    buyer: n(BUYER_INITIAL_COINS),
    min: n(MIN_WITHDRAWAL_COINS),
    minUsd: n(MIN_WITHDRAWAL_COINS / COINS_PER_DOLLAR_WITHDRAW),
    buyRate: n(COINS_PER_DOLLAR_BUY),
    withdrawRate: n(COINS_PER_DOLLAR_WITHDRAW),
    lowCoins: n(low.coins),
    lowPrice: n(low.price),
    highCoins: n(high.coins),
    highPrice: n(high.price),
    days: n(DEFAULT_AUTO_APPROVE_AFTER_MS / 86_400_000),
    minutes: n(WITHDRAWAL_CONFIRM_LINK_MS / 60_000),
    daily: n(limits.dailyWithdrawal),
    weekly: n(limits.weeklyWithdrawal),
    cap0: n(limits.earningCaps[0]),
    cap1: n(limits.earningCaps[1]),
    cap2: n(limits.earningCaps[2]),
    cap3: n(limits.earningCaps[3]),
  };
  const [activeCategory, setActiveCategory] = useState(0);
  const [open, setOpen] = useState<number | null>(null);

  const cat = FAQ_CATEGORIES[activeCategory];

  return (
    <main className="pb-15 md:pb-24">
      
      <section className="relative overflow-hidden bg-primary py-15 md:py-20 px-4 md:px-8">
        <div className="pointer-events-none absolute -top-20 -right-20 w-80 h-80 rounded-full bg-secondary/10" />
        <div className="pointer-events-none absolute -bottom-12 -left-12 w-56 h-56 rounded-full bg-white/5" />
        <div className="relative max-w-4xl mx-auto text-center">
          <span className="inline-block bg-secondary/20 text-mint px-3 py-1 text-[10px] font-bold uppercase tracking-widest rounded mb-5">
            {t("eyebrow")}
          </span>
          <h1 className="font-headline text-4xl sm:text-5xl md:text-6xl font-extrabold text-white tracking-tighter leading-none mb-4">
            {t("titleA")}
            <br />
            <span className="text-secondary">{t("titleB")}</span>
          </h1>
          <p className="text-white/70 text-sm mt-4 max-w-xl mx-auto leading-relaxed">
            {t("subtitle")}{" "}
            <Link
              href="/support"
              className="text-mint font-semibold hover:underline"
            >
              {t("contactSupport")}
            </Link>
          </p>
        </div>
      </section>

      
      <section className="max-w-5xl mx-auto px-4 md:px-8 -mt-6 relative z-10">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {FAQ_CATEGORIES.map((c, i) => (
            <button
              key={c.key}
              onClick={() => {
                setActiveCategory(i);
                setOpen(null);
              }}
              className={`text-left rounded-2xl border shadow-md p-3 sm:p-5 transition-all ${
                activeCategory === i
                  ? "bg-primary border-primary shadow-lg"
                  : "bg-white border-primary/5 hover:border-secondary/20 hover:shadow-md"
              }`}
            >
              {(() => { const Icon = iconMap[c.icon] ?? MdCategory; return <Icon className="text-xl text-secondary" />; })()}
              <p
                className={`font-headline text-sm sm:text-lg font-extrabold ${activeCategory === i ? "text-white" : "text-primary"}`}
              >
                {t(`categories.${c.key}.label`)}
              </p>
              <p
                className={`text-[11px] mt-1 leading-snug ${activeCategory === i ? "text-white/70" : "text-primary/70"}`}
              >
                {t(`categories.${c.key}.desc`)}
              </p>
            </button>
          ))}
        </div>
      </section>

      
      <section className="max-w-5xl mx-auto px-4 md:px-8 mt-10">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center">
            {(() => { const Icon = iconMap[cat.icon] ?? MdCategory; return <Icon className="text-base text-secondary" />; })()}
          </div>
          <h2 className="font-headline font-bold text-primary text-lg">{t(`categories.${cat.key}.label`)}</h2>
          <span
            className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${cat.color}`}
          >
            {t("questions", { count: cat.items.length, n: n(cat.items.length) })}
          </span>
        </div>

        <div className="space-y-3">
          {cat.items.map((item, i) => (
            <div
              key={i}
              className={`bg-white rounded-2xl border overflow-hidden shadow-sm transition-all ${
                open === i
                  ? "border-secondary/20 shadow-md"
                  : "border-primary/5"
              }`}
            >
              <button
                className="flex justify-between items-center w-full text-left px-4 sm:px-7 py-5 gap-4"
                onClick={() => setOpen(open === i ? null : i)}
              >
                <div className="flex items-center gap-4">
                  <span
                    className={`shrink-0 w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold font-headline transition-colors duration-200 ${
                      open === i
                        ? "bg-secondary text-white"
                        : "bg-secondary/10 text-secondary"
                    }`}
                  >
                    {formatNumber(i + 1, locale, { minimumIntegerDigits: 2 })}
                  </span>
                  <span className="font-bold text-primary text-sm">{t(`items.${cat.key}.${item}.q`)}</span>
                </div>
                <MdExpandMore className="text-primary/30 shrink-0 group-open:rotate-180 transition-transform duration-300" />
              </button>
              {open === i && (
                <div className="px-4 sm:px-7 pb-6 sm:pl-19 border-t border-primary/5">
                  <p className="text-primary/70 text-sm leading-relaxed pt-4">
                    {t(`items.${cat.key}.${item}.a`, params)}
                  </p>
                </div>
              )}
            </div>
          ))}
        </div>
      </section>

      
      <section className="max-w-5xl mx-auto px-4 md:px-8 mt-16">
        <div className="bg-primary rounded-3xl p-7 md:p-14 flex flex-col md:flex-row items-center justify-between gap-8">
          <div>
            <h3 className="font-headline text-2xl font-extrabold text-white mb-2">
              {t("stillTitle")}
            </h3>
            <p className="text-white/70 text-sm max-w-md leading-relaxed">
              {t("stillBody")}
            </p>
          </div>
          <div className="flex flex-wrap gap-3 shrink-0">
            <Link
              href="/support"
              className="inline-flex items-center gap-2 bg-secondary text-white px-6 py-3 rounded-lg font-bold text-sm hover:bg-secondary/90 transition-colors"
            >
              <MdSupportAgent className="text-sm" />
              {t("contact")}
            </Link>
            <Link
              href="/how-it-works"
              className="inline-flex items-center gap-2 bg-white/10 text-white px-6 py-3 rounded-lg font-bold text-sm hover:bg-white/20 transition-colors"
            >
              <MdHelp className="text-sm" />
              {t("how")}
            </Link>
          </div>
        </div>
      </section>
    </main>
  );
}


