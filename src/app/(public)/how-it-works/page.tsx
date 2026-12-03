import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { formatNumber } from "@/lib/format";
import type { Locale } from "@/i18n/config";
import {
  COIN_PACKAGES,
  COINS_PER_DOLLAR_BUY,
  COINS_PER_DOLLAR_WITHDRAW,
  MIN_WITHDRAWAL_COINS,
  WITHDRAWAL_CONFIRM_LINK_MS,
  WORKER_INITIAL_COINS,
} from "@/lib/constants";
import iconMap from '@/lib/iconMap';
import { MdArrowForward, MdBusinessCenter, MdCategory, MdEngineering, MdSavings, MdShoppingCart, MdSwapHoriz } from 'react-icons/md';

// The text comes from messages/*.json (howItWorks); numbers come from the constants the platform enforces.
const BUYER_STEPS = [
  { key: "buy", icon: "toll" },
  { key: "post", icon: "post_add" },
  { key: "submit", icon: "group" },
  { key: "approve", icon: "verified" },
];

const WORKER_STEPS = [
  { key: "account", icon: "person_add" },
  { key: "browse", icon: "search" },
  { key: "work", icon: "upload_file" },
  { key: "earn", icon: "savings" },
];

const COIN_FACTS = [
  { key: "buy", color: "bg-blue-50 text-blue-700" },
  { key: "withdraw", color: "bg-green-50 text-green-700" },
  { key: "min", color: "bg-amber-50 text-amber-700" },
  { key: "confirm", color: "bg-purple-50 text-purple-700" },
];

const PAYMENT_METHODS = [
  { key: "stripe", icon: "credit_card", name: "Stripe" },
  { key: "bkash", icon: "phone_android", name: "bKash" },
  { key: "sslcommerz", icon: "account_balance", name: "SSLCommerz" },
];

export default async function HowItWorksPage() {
  const t = await getTranslations("howItWorks");
  const locale = (await getLocale()) as Locale;
  const n = (v: number) => formatNumber(v, locale);
  const low = COIN_PACKAGES[0];
  const params = {
    starter: n(WORKER_INITIAL_COINS),
    min: n(MIN_WITHDRAWAL_COINS),
    buyRate: n(COINS_PER_DOLLAR_BUY),
    withdrawRate: n(COINS_PER_DOLLAR_WITHDRAW),
    lowCoins: n(low.coins),
    lowPrice: n(low.price),
    minutes: n(WITHDRAWAL_CONFIRM_LINK_MS / 60_000),
    example: n(100),
    exampleUsd: n(100 / COINS_PER_DOLLAR_BUY),
    exampleWorth: n(100 / COINS_PER_DOLLAR_WITHDRAW),
  };
  return (
    <main className="pb-24 overflow-hidden">
      
      <section className="relative overflow-hidden bg-primary py-15 md:py-24 px-4 md:px-8">
        <div className="pointer-events-none absolute -top-24 -right-24 w-96 h-96 rounded-full bg-secondary/10" />
        <div className="pointer-events-none absolute -bottom-16 -left-16 w-64 h-64 rounded-full bg-white/5" />
        <div className="relative max-w-4xl mx-auto text-center">
          <span className="inline-block bg-secondary/20 text-secondary px-3 py-1 text-[10px] font-bold uppercase tracking-widest rounded mb-5">
            {t("eyebrow")}
          </span>
          <h1 className="font-headline text-4xl sm:text-5xl md:text-7xl font-extrabold text-white tracking-tighter leading-none mb-6">
            {t("titleA")}
            <br />
            <span className="text-secondary">{t("titleB")}</span>
          </h1>
          <p className="text-white/60 text-base sm:text-lg max-w-2xl mx-auto leading-relaxed">
            {t("subtitle")}
          </p>
          <div className="flex flex-wrap justify-center gap-4 mt-10">
            <Link
              href="/register"
              className="bg-secondary text-white px-7 py-3 rounded-lg font-bold text-sm hover:bg-secondary/90 transition-colors"
            >
              {t("start")}
            </Link>
            <Link
              href="/tasks"
              className="bg-white/10 text-white px-7 py-3 rounded-lg font-bold text-sm hover:bg-white/20 transition-colors"
            >
              {t("browse")}
            </Link>
          </div>
        </div>
      </section>

      
      <section className="max-w-5xl mx-auto px-4 md:px-8 -mt-8 relative z-10">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4">
          {COIN_FACTS.map((f) => (
            <div
              key={f.key}
              className="bg-white rounded-2xl border border-primary/5 shadow-md p-4 sm:p-5 text-center"
            >
              <MdCategory className="text-secondary text-xl" />
              <p className="font-headline text-sm sm:text-base font-extrabold text-primary">
                {t(`facts.${f.key}.label`, params)}
              </p>
              <p className="text-[11px] text-primary/40 mt-1">{t(`facts.${f.key}.sub`)}</p>
            </div>
          ))}
        </div>
      </section>

      
      <section className="max-w-5xl mx-auto px-4 md:px-8 mt-10 sm:mt-20">
        <div className="flex items-center gap-4 mb-8 sm:mb-10">
          <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-xl bg-primary flex items-center justify-center shrink-0">
            <MdBusinessCenter className="text-3xl text-secondary" />
          </div>
          <div>
            <span className="text-[10px] font-bold uppercase tracking-widest text-secondary">
              {t("forBuyers")}
            </span>
            <h2 className="font-headline text-2xl sm:text-3xl font-extrabold text-primary tracking-tighter">
              {t("buyersTitle")}
            </h2>
          </div>
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
          {BUYER_STEPS.map((s, i) => (
            <div
              key={s.key}
              className="group bg-white rounded-2xl border border-primary/5 shadow-sm hover:shadow-md hover:border-secondary/20 transition-all p-5 sm:p-6"
            >
              <div className="flex items-center gap-3 mb-4">
                <div className="w-10 h-10 rounded-xl bg-primary group-hover:bg-secondary transition-colors flex items-center justify-center shrink-0">
                  {(() => { const Icon = iconMap[s.icon] ?? MdCategory; return <Icon className="text-xl group-hover:text-white text-secondary" />; })()}
                </div>
                <span className="font-headline text-2xl font-extrabold text-primary/10">
                  {formatNumber(i + 1, locale, { minimumIntegerDigits: 2 })}
                </span>
              </div>
              <h3 className="font-bold text-primary mb-2">{t(`buyerSteps.${s.key}.title`)}</h3>
              <p className="text-sm text-primary/55 leading-relaxed">
                {t(`buyerSteps.${s.key}.desc`, params)}
              </p>
            </div>
          ))}
        </div>
      </section>

      
      <div className="max-w-5xl mx-auto px-4 md:px-8 mt-12 mb-12 sm:mt-16 sm:mb-16">
        <div className="h-px bg-primary/5" />
      </div>

      
      <section className="max-w-5xl mx-auto px-4 md:px-8">
        <div className="flex items-center gap-4 mb-8 sm:mb-10">
          <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-xl bg-secondary flex items-center justify-center shrink-0">
            <MdEngineering className="text-white text-3xl" />
          </div>
          <div>
            <span className="text-[10px] font-bold uppercase tracking-widest text-secondary">
              {t("forWorkers")}
            </span>
            <h2 className="font-headline text-2xl sm:text-3xl font-extrabold text-primary tracking-tighter">
              {t("workersTitle")}
            </h2>
          </div>
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
          {WORKER_STEPS.map((s, i) => (
            <div
              key={s.key}
              className="group bg-white rounded-2xl border border-primary/5 shadow-sm hover:shadow-md hover:border-secondary/20 transition-all p-5 sm:p-6"
            >
              <div className="flex items-center gap-3 mb-4">
                <div className="w-10 h-10 rounded-xl bg-secondary/10 group-hover:bg-secondary transition-colors flex items-center justify-center shrink-0">
                  {(() => { const Icon = iconMap[s.icon] ?? MdCategory; return <Icon className="text-xl group-hover:text-white text-secondary" />; })()}
                </div>
                <span className="font-headline text-2xl font-extrabold text-primary/10">
                  {formatNumber(i + 1, locale, { minimumIntegerDigits: 2 })}
                </span>
              </div>
              <h3 className="font-bold text-primary mb-2">{t(`workerSteps.${s.key}.title`)}</h3>
              <p className="text-sm text-primary/55 leading-relaxed">
                {t(`workerSteps.${s.key}.desc`, params)}
              </p>
            </div>
          ))}
        </div>
      </section>

      
      <section className="max-w-5xl mx-auto px-4 md:px-8 py-15 md:py-32">
        <div className="bg-primary rounded-3xl p-6 sm:p-10 md:p-14">
          <div className="text-center mb-8 sm:mb-10">
            <span className="inline-block bg-secondary/20 text-secondary px-3 py-1 text-[10px] font-bold uppercase tracking-widest rounded mb-4">
              {t("economy")}
            </span>
            <h2 className="font-headline text-2xl sm:text-3xl font-extrabold text-white tracking-tighter">
              {t("pricing")}
            </h2>
            <p className="text-white/50 text-sm mt-2 max-w-lg mx-auto">
              {t("spread")}
            </p>
          </div>
          <div className="grid sm:grid-cols-3 gap-4 sm:gap-6 mb-6 sm:mb-10">
            <div className="bg-white/5 rounded-2xl p-5 sm:p-6 text-center">
              <MdShoppingCart className="text-secondary text-3xl mb-3 block" />
              <p className="font-headline text-xl sm:text-2xl font-extrabold text-white">
                {t("buyLine", params)}
              </p>
              <p className="text-white/40 text-xs mt-1">{t("facts.buy.sub")}</p>
            </div>
            <div className="bg-secondary/20 rounded-2xl p-5 sm:p-6 text-center flex flex-col items-center justify-center">
              <MdSwapHoriz className="text-secondary text-3xl mb-3 block" />
              <p className="font-headline text-lg font-extrabold text-white">
                {t("fee")}
              </p>
              <p className="text-white/40 text-xs mt-1">
                {t("feeSub")}
              </p>
            </div>
            <div className="bg-white/5 rounded-2xl p-5 sm:p-6 text-center">
              <MdSavings className="text-secondary text-3xl mb-3 block" />
              <p className="font-headline text-xl sm:text-2xl font-extrabold text-white">
                {t("withdrawLine", params)}
              </p>
              <p className="text-white/40 text-xs mt-1">
                {t("facts.withdraw.sub")}
              </p>
            </div>
          </div>
          <div className="bg-white/5 rounded-2xl p-5 sm:p-6">
            <p className="text-white/60 text-sm text-center leading-relaxed">
              {t("example", params)}
            </p>
          </div>
        </div>
      </section>

      
      <section className="max-w-5xl mx-auto px-4 md:px-8 pb-15 md:pb-32">
        <div className="text-center mb-8">
          <span className="inline-block bg-secondary/10 text-secondary px-3 py-1 text-[10px] font-bold uppercase tracking-widest rounded mb-4">
            {t("methods")}
          </span>
          <h2 className="font-headline text-2xl sm:text-3xl font-extrabold text-primary tracking-tighter">
            {t("methodsTitle")}
          </h2>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-5">
          {PAYMENT_METHODS.map((m) => (
            <div
              key={m.key}
              className="bg-white rounded-2xl border border-primary/5 shadow-sm p-6 sm:p-7 text-center hover:shadow-md hover:border-secondary/20 transition-all flex items-center justify-center gap-1 flex-col"
            >
              {(() => { const Icon = iconMap[m.icon] ?? MdCategory; return <Icon className="text-xl text-secondary" />; })()}
              <p className="font-bold text-primary">{m.name}</p>
              <p className="text-xs text-primary/40 mt-1">{t(`payments.${m.key}`)}</p>
            </div>
          ))}
        </div>
      </section>

      
      <section className="max-w-5xl mx-auto px-4 md:px-8 pb-15 md:pb-32">
        <div className="grid md:grid-cols-2 gap-5 sm:gap-6">
          <div className="bg-secondary/10 rounded-2xl p-6 sm:p-8 flex flex-col justify-between">
            <div>
              <MdEngineering className="text-secondary text-3xl" />
              <h3 className="font-headline text-xl font-bold text-primary mb-2">
                {t("readyTitle")}
              </h3>
              <p className="text-sm text-primary/60 leading-relaxed">
                {t("readyBody", params)}
              </p>
            </div>
            <Link
              href="/register"
              className="mt-6 inline-flex items-center gap-2 bg-secondary text-white px-6 py-3 rounded-lg font-bold text-sm hover:bg-secondary/90 transition-colors w-fit"
            >
              <MdArrowForward className="text-base" />
              {t("join")}
            </Link>
          </div>
          <div className="bg-primary rounded-2xl p-6 sm:p-8 flex flex-col justify-between">
            <div>
              <MdBusinessCenter className="text-3xl text-secondary" />
              <h3 className="font-headline text-xl font-bold text-white mb-2">
                {t("needTitle")}
              </h3>
              <p className="text-sm text-white/60 leading-relaxed">
                {t("needBody")}
              </p>
            </div>
            <Link
              href="/register"
              className="mt-6 inline-flex items-center gap-2 bg-white/10 text-white px-6 py-3 rounded-lg font-bold text-sm hover:bg-white/20 transition-colors w-fit"
            >
              <MdArrowForward className="text-base" />
              {t("post")}
            </Link>
          </div>
        </div>
      </section>
    </main>
  );
}



