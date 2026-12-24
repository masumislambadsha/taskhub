import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { formatNumber } from "@/lib/format";
import type { Locale } from "@/i18n/config";
import {
  COINS_PER_DOLLAR_BUY,
  COINS_PER_DOLLAR_WITHDRAW,
  MIN_WITHDRAWAL_COINS,
  WITHDRAWAL_CONFIRM_LINK_MS,
} from "@/lib/constants";
import iconMap from '@/lib/iconMap';
import { MdArrowForward, MdBusinessCenter, MdCategory, MdEngineering, MdHandshake } from 'react-icons/md';
import NamedIcon from "@/components/ui/NamedIcon";

// The text comes from messages/*.json (about). The strip of figures shows platform rules taken from the
// constants, not usage numbers: this repository measures no users, tasks or payout times.
const STATS = [
  { key: "buy", icon: "shopping_cart" },
  { key: "withdraw", icon: "savings" },
  { key: "min", icon: "account_balance_wallet" },
  { key: "confirm", icon: "schedule" },
];

const VALUES = [
  { key: "trust", icon: "verified" },
  { key: "speed", icon: "bolt" },
  { key: "global", icon: "public" },
  { key: "earnings", icon: "trending_up" },
];

const TIMELINE = ["idea", "build", "launch", "now"];

const TECH = [
  { name: "Next.js", icon: "code" },
  { name: "TypeScript", icon: "data_object" },
  { name: "MongoDB", icon: "storage" },
  { name: "NextAuth.js", icon: "lock" },
  { name: "Tailwind CSS", icon: "palette" },
  { name: "Stripe / bKash", icon: "payments" },
];

export default async function AboutPage() {
  const t = await getTranslations("about");
  const locale = (await getLocale()) as Locale;
  const n = (v: number) => formatNumber(v, locale);
  const params = {
    buyRate: n(COINS_PER_DOLLAR_BUY),
    withdrawRate: n(COINS_PER_DOLLAR_WITHDRAW),
    min: n(MIN_WITHDRAWAL_COINS),
    minutes: n(WITHDRAWAL_CONFIRM_LINK_MS / 60_000),
  };
  return (
    <main className="pb-24">
      
      <section className="relative overflow-hidden bg-primary py-16 sm:py-24 px-4 sm:px-8">
        <div className="pointer-events-none absolute -top-24 -right-24 w-96 h-96 rounded-full bg-secondary/10" />
        <div className="pointer-events-none absolute -bottom-16 -left-16 w-64 h-64 rounded-full bg-white/5" />
        <div className="relative max-w-4xl mx-auto text-center">
          <span className="inline-block bg-secondary/20 text-mint px-3 py-1 text-[10px] font-bold uppercase tracking-widest rounded mb-5">
            {t("eyebrow")}
          </span>
          <h1 className="font-headline text-4xl sm:text-5xl md:text-7xl font-extrabold text-white tracking-tighter leading-none mb-6">
            {t("titleA")}
            <br />
            <span className="text-mint">{t("titleB")}</span>
          </h1>
          <p className="text-white/70 text-sm sm:text-lg max-w-2xl mx-auto leading-relaxed">
            {t("subtitle")}
          </p>
          <div className="flex flex-col sm:flex-row justify-center gap-4 mt-10">
            <Link
              href="/register"
              className="bg-secondary text-white sm:px-7 px-4 py-3  rounded-lg font-bold text-sm hover:bg-secondary/90 transition-colors"
            >
              {t("start")}
            </Link>
            <Link
              href="/how-it-works"
              className="bg-white/10 text-white sm:px-7 px-4 py-3 rounded-lg font-bold text-sm hover:bg-white/20 transition-colors"
            >
              {t("how")}
            </Link>
          </div>
        </div>
      </section>

      
      <section className="max-w-5xl mx-auto px-4 sm:px-8 mt-6 sm:-mt-8 relative z-10">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4">
          {STATS.map((s) => (
            <div
              key={s.key}
              className="bg-white rounded-2xl border border-primary/5 shadow-md p-6 text-center flex flex-col items-center justify-center gap-1 group hover:bg-primary transition-all duration-200 "
            >
              {(() => { const Icon = iconMap[s.icon] ?? MdCategory; return <Icon className="text-2xl text-secondary group-hover:text-white transition-all duration-200" />; })()}
              <p className="font-headline text-[26px] sm:text-3xl font-extrabold text-primary group-hover:text-white transition-all duration-200">
                {t(`stats.${s.key}.value`, params)}
              </p>
              <p className="text-[10px] sm:text-xs group-hover:text-white text-primary/70 mt-1 font-medium">
                {t(`stats.${s.key}.label`)}
              </p>
            </div>
          ))}
        </div>
      </section>

      
      <section className="max-w-5xl mx-auto px-4 sm:px-8 mt-15 sm:mt-20 grid md:grid-cols-2 gap-12 items-center">
        <div>
          <span className="inline-block bg-secondary/10 text-secondary px-3 py-1 text-[10px] font-bold uppercase tracking-widest rounded mb-4">
            {t("mission")}
          </span>
          <h2 className="font-headline text-3xl sm:text-4xl font-extrabold text-primary tracking-tighter mb-5">
            {t("missionTitle")}
          </h2>
          <p className="text-primary/70 leading-relaxed mb-4">
            {t("missionA")}
          </p>
          <p className="text-primary/70 leading-relaxed">
            {t("missionB")}
          </p>
        </div>
        <div className="relative h-72 hidden md:block">
          <div className="absolute inset-0 bg-secondary/5 rounded-3xl rotate-3" />
          <div className="absolute inset-0 bg-primary/5 rounded-3xl -rotate-2" />
          <div className="absolute inset-0 bg-white rounded-3xl border border-primary/10 shadow-lg flex flex-col justify-center items-center gap-4 p-8">
            <MdHandshake className="text-secondary text-5xl" />
            <p className="font-headline text-xl font-bold text-primary text-center">
              {t("fairA")}
              <br />
              {t("fairB")}
            </p>
            <p className="text-xs text-primary/70 text-center">
              {t("fairSub")}
            </p>
          </div>
        </div>
      </section>

      
      <section className="max-w-5xl mx-auto px-4 sm:px-8 mt-16 sm:mt-20">
        <div className="text-center mb-10 sm:mb-12">
          <span className="inline-block bg-amber-100 text-amber-900 px-3 py-1 text-[10px] font-bold uppercase tracking-widest rounded mb-4">
            {t("stand")}
          </span>
          <h2 className="font-headline text-[26.5px] sm:text-4xl font-extrabold text-primary tracking-tighter">
            {t("principles")}
          </h2>
        </div>
        <div className="grid sm:grid-cols-2 gap-6">
          {VALUES.map((v, i) => (
            <div
              key={v.key}
              className="group bg-white rounded-2xl border border-primary/5 shadow-sm p-4 sm:p-7 hover:shadow-md hover:border-secondary/20 transition-all hover:bg-primary  duration-300"
            >
              <div className="flex items-start gap-5">
                <div className="shrink-0 w-12 h-12 rounded-xl bg-secondary/10 flex items-center justify-center group-hover:bg-secondary/20 transition-colors">
                  <NamedIcon name={v.icon} className="text-secondary group-hover:text-white text-xl" />
                </div>
                <div>
                  <div className="flex items-center gap-2 mb-2">
                    <span className="text-[10px] font-bold group-hover:text-white text-primary/70 font-headline">
                      {formatNumber(i + 1, locale, { minimumIntegerDigits: 2 })}
                    </span>
                    <h3 className="font-bold group-hover:text-white text-primary">{t(`values.${v.key}.title`)}</h3>
                  </div>
                  <p className="text-[12px]  group-hover:text-white sm:text-sm text-primary/70 leading-relaxed">
                    {t(`values.${v.key}.desc`)}
                  </p>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      
      <section className="max-w-5xl mx-auto px-4 sm:px-8 mt-16 sm:mt-24">
        <div className="text-center mb-10 sm:mb-12">
          <span className="inline-block bg-primary/10 text-primary px-3 py-1 text-[10px] font-bold uppercase tracking-widest rounded mb-4">
            {t("journey")}
          </span>
          <h2 className="font-headline text-3xl sm:text-4xl font-extrabold text-primary tracking-tighter">
            {t("journeyTitle")}
          </h2>
        </div>
        <div className="relative">
          <div className="absolute left-6 top-0 bottom-0 w-px bg-primary/10 hidden md:block" />
          <div className="space-y-6 sm:space-y-8">
            {TIMELINE.map((k) => (
              <div key={k} className="flex gap-4 sm:gap-8 items-start">
                <div className="shrink-0 w-10 h-10 sm:w-12 sm:h-12 rounded-full bg-primary flex items-center justify-center z-10 shadow-md">
                  <span className="text-[8px] font-extrabold text-white/90 font-headline uppercase">
                    {t(`timeline.${k}.year`)}
                  </span>
                </div>
                <div className="bg-white rounded-2xl border border-primary/5 shadow-sm p-5 sm:p-6 flex-1">
                  <h3 className="font-bold text-primary mb-1">{t(`timeline.${k}.title`)}</h3>
                  <p className="text-xs sm:text-sm text-primary/70 leading-relaxed">
                    {t(`timeline.${k}.desc`)}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      
      <section className="max-w-5xl mx-auto px-4 sm:px-8 mt-16 sm:mt-24">
        <div className="bg-primary rounded-3xl p-5 sm:p-10 md:p-14">
          <div className="text-center mb-10">
            <span className="inline-block bg-secondary/20 text-mint px-3 py-1 text-[10px] font-bold uppercase tracking-widest rounded mb-4">
              {t("hood")}
            </span>
            <h2 className="font-headline text-3xl font-extrabold text-white tracking-tighter">
              {t("tech")}
            </h2>
            <p className="text-white/70 text-sm mt-2">
              {t("techSub")}
            </p>
          </div>
          <div className="flex flex-col sm:grid sm:grid-cols-3 gap-4">
            {TECH.map((tk) => (
              <div
                key={tk.name}
                className="flex items-center gap-3 bg-white/5 hover:bg-white/10 transition-colors rounded-xl px-5 py-4"
              >
                <NamedIcon name={tk.icon} className="text-mint text-xl" />
                <span className="text-white font-semibold text-sm">
                  {tk.name}
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>

      
      <section className="max-w-5xl mx-auto px-4 sm:px-8 mt-10 sm:mt-16">
        <div className="grid md:grid-cols-2 gap-6">
          <div className="bg-secondary/10 rounded-2xl p-8 flex flex-col justify-between">
            <div>
              <MdEngineering className="text-secondary text-3xl" />
              <h3 className="font-headline text-xl font-bold text-primary mb-2">
                {t("readyTitle")}
              </h3>
              <p className="text-sm text-primary/80 leading-relaxed">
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
          <div className="bg-primary rounded-2xl p-8 flex flex-col justify-between">
            <div>
              <MdBusinessCenter className="text-3xl text-mint" />
              <h3 className="font-headline text-xl font-bold text-white mb-2">
                {t("needTitle")}
              </h3>
              <p className="text-sm text-white/70 leading-relaxed">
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



