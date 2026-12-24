import Link from "next/link";
import { getLocale } from "next-intl/server";
import iconMap from '@/lib/iconMap';
import { MdCategory, MdCheckCircle, MdGavel, MdPrivacyTip, MdSupportAgent } from 'react-icons/md';
import type { Locale } from "@/i18n/config";
import { getPrivacyContent } from "@/lib/legal/privacy-content";
import NamedIcon from "@/components/ui/NamedIcon";

export default async function PrivacyPage() {
  const c = getPrivacyContent((await getLocale()) as Locale);
  return (
    <main className="pb-24">
      {c.draft && (
        <div role="note" className="bg-amber-50 border-b border-amber-200 text-amber-900 text-xs sm:text-sm px-4 py-2 text-center">
          খসড়া অনুবাদ — আইনি ও ভাষাগত পর্যালোচনা বাকি। আইনগতভাবে ইংরেজি সংস্করণই প্রযোজ্য।
        </div>
      )}
      
      <section className="relative overflow-hidden bg-primary py-16 sm:py-20 px-4 sm:px-8">
        <div className="pointer-events-none absolute -top-20 -right-20 w-80 h-80 rounded-full bg-secondary/10" />
        <div className="pointer-events-none absolute -bottom-12 -left-12 w-56 h-56 rounded-full bg-white/5" />
        <div className="relative max-w-4xl mx-auto">
          <span className="inline-block bg-secondary/20 text-mint px-3 py-1 text-[10px] font-bold uppercase tracking-widest rounded mb-5">
            {c.legal}
          </span>
          <h1 className="font-headline text-4xl sm:text-5xl md:text-6xl font-extrabold text-white tracking-tighter leading-none mb-4">
            {c.titleTop}
            <br />
            <span className="text-mint">{c.titleBottom}</span>
          </h1>
          <p className="text-white/70 text-sm mt-4 max-w-xl leading-relaxed">
{c.intro}
          </p>
          <p className="text-white/70 text-xs mt-4">
            {c.lastUpdated}
          </p>
        </div>
      </section>

      
      <section className="max-w-5xl mx-auto px-4 sm:px-8 mt-6 sm:-mt-6 relative z-10">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4">
          {c.principles.map((p) => (
            <div
              key={p.title}
              className="bg-white rounded-2xl border border-primary/5 shadow-md p-5 text-center flex flex-col items-center justify-center gap-1 group hover:bg-primary transition-all duration-200 "
            >
              <NamedIcon name={p.icon} className="text-secondary group-hover:text-mint text-xl" />
              <p className="font-headline text-xs sm:text-sm md:text-lg font-extrabold text-primary group-hover:text-white transition-all duration-200 ">
                {p.title}
              </p>
              <p className="text-[11px] text-primary/70 mt-1 group-hover:text-white/70 transition-all duration-200 leading-snug">
                {p.desc}
              </p>
            </div>
          ))}
        </div>
      </section>

      
      <section className="max-w-5xl mx-auto px-4 sm:px-8 mt-10 sm:mt-12">
        <div className="bg-secondary/5 border border-secondary/20 rounded-2xl p-5 sm:p-7 sm:grid sm:grid-cols-1 md:flex  gap-4 sm:gap-5 items-start">
          <MdPrivacyTip className="text-5xl" />
          <div>
            <p className="font-bold text-primary mb-1">{c.shortTitle}</p>
            <p className="text-sm text-primary/70 leading-relaxed">
              {c.short}
            </p>
          </div>
        </div>
      </section>

      
      <section className="max-w-5xl mx-auto px-4 sm:px-8 mt-10 sm:mt-14 space-y-4 sm:space-y-5">
        {c.sections.map((s) => (
          <div
            key={s.number}
            className="group bg-white rounded-2xl border border-primary/5 shadow-sm hover:shadow-md hover:border-secondary/20 transition-all p-4 sm:p-7"
          >
            <div className="flex gap-4 sm:gap-5 items-start">
              <div className="shrink-0 w-12 h-12 rounded-xl bg-primary flex items-center justify-center group-hover:bg-secondary transition-colors">
                <NamedIcon name={s.icon} className="text-xl text-mint group-hover:text-white" />
              </div>
              <div className="flex-1">
                <div className="flex flex-wrap items-center gap-3 mb-2">
                  <span className="text-[10px] font-extrabold text-primary/70 font-headline">
                    {s.number}
                  </span>
                  <h2 className="font-headline font-bold text-primary text-base">
                    {s.title}
                  </h2>
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${s.badgeColor}`}
                  >
                    {s.badge}
                  </span>
                </div>
                <p className="text-xs sm:text-sm text-primary/70 leading-relaxed mb-3">
                  {s.content}
                </p>
                {s.bullets.length > 0 && (
                  <ul className="space-y-1.5">
                    {s.bullets.map((b) => (
                      <li
                        key={b}
                        className="flex items-start gap-2 text-sm text-primary/70"
                      >
                        <MdCheckCircle className="text-secondary text-lg sm:text-sm" />
                        {b}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </div>
        ))}
      </section>

      
      <section className="max-w-5xl mx-auto px-4 sm:px-8 mt-12 sm:mt-16">
        <div className="bg-primary rounded-3xl p-7 sm:p-10 md:p-14 flex flex-col md:flex-row items-center justify-between gap-8">
          <div>
            <h3 className="font-headline text-2xl font-extrabold text-white mb-2">
              {c.ctaTitle}
            </h3>
            <p className="text-white/70 text-xs sm:text-sm max-w-md leading-relaxed">
              {c.ctaBody}
            </p>
          </div>
          <div className="flex flex-wrap gap-3 shrink-0">
            <Link
              href="/support"
              className="inline-flex items-center gap-2 bg-secondary text-white px-6 py-3 rounded-lg font-bold text-xs sm:text-sm hover:bg-secondary/90 transition-colors"
            >
              <MdSupportAgent className="text-sm" />
              {c.contactSupport}
            </Link>
            <Link
              href="/terms"
              className="inline-flex items-center gap-2 bg-white/10 text-white px-6 py-3 rounded-lg font-bold text-xs sm:text-sm hover:bg-white/20 transition-colors"
            >
              <MdGavel className="text-sm" />
              {c.terms}
            </Link>
          </div>
        </div>
      </section>
    </main>
  );
}



