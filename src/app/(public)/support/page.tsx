"use client";
import iconMap from '@/lib/iconMap';
import { MdArrowForward, MdCategory, MdCheckCircle, MdExpandMore, MdSchedule, MdSend, MdTipsAndUpdates } from 'react-icons/md';

import { useState } from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { contactSchema, ContactFormData } from "@/lib/validators/contact";
import axios from "axios";
import { useLocale, useTranslations } from "next-intl";
import { useApiError } from "@/lib/use-api-error";
import { formatNumber } from "@/lib/format";
import { WORKER_INITIAL_COINS } from "@/lib/constants";
import type { Locale } from "@/i18n/config";
import MyTickets from "./MyTickets";
import NamedIcon from "@/components/ui/NamedIcon";

// The text for these comes from messages/*.json (support.categories, support.faqs, support.info).
const CATEGORIES = [
  { key: "payments", icon: "payments", label: "Payments & Billing", color: "bg-green-50 text-green-700" },
  { key: "tasks", icon: "assignment", label: "Tasks & Submissions", color: "bg-blue-50 text-blue-700" },
  { key: "account", icon: "account_circle", label: "Account & Profile", color: "bg-purple-50 text-purple-700" },
  { key: "disputes", icon: "gavel", label: "Disputes", color: "bg-red-50 text-red-700" },
  { key: "buyers", icon: "business_center", label: "For Buyers", color: "bg-amber-50 text-amber-700" },
  { key: "technical", icon: "bug_report", label: "Technical Support", color: "bg-slate-100 text-slate-700" },
];

const FAQ_KEYS = ["start", "coins", "paid", "rejected", "minimum", "contact"];

const CONTACT_INFO = [
  { key: "response", icon: "schedule" },
  { key: "languages", icon: "language" },
  { key: "secure", icon: "verified_user" },
];

// The shared Zod schema carries English sentences; these are the ones this form can show.
const VALIDATION: Record<string, string> = {
  "Name must be at least 2 characters": "name",
  "Invalid email address": "email",
  "Subject must be at least 3 characters": "subject",
  "Message must be at least 10 characters": "message",
};

const USEFUL_LINKS = [
  { href: "/how-it-works", key: "how", icon: "help" },
  { href: "/terms", key: "terms", icon: "gavel" },
  { href: "/privacy", key: "privacy", icon: "privacy_tip" },
  { href: "/faq", key: "faq", icon: "quiz" },
];

export default function SupportPage() {
  const t = useTranslations("support");
  const tc = useTranslations("contact");
  const locale = useLocale() as Locale;
  const v = (m?: string) => (m && VALIDATION[m] ? tc(`validation.${VALIDATION[m]}`) : m);
  const errorText = useApiError();
  const [open, setOpen] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<ContactFormData>({
    resolver: zodResolver(contactSchema),
    defaultValues: { subject: "" },
  });

  async function onSend(data: ContactFormData) {
    setLoading(true);
    setSubmitError(null);
    try {
      await axios.post("/api/v1/contact", data);
      setSent(true);
      reset();
    } catch (err) {
      setSubmitError(errorText(err));
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="pb-15 sm:pb-24">
      
      <section className="relative overflow-hidden bg-primary py-16 sm:py-20 px-4 sm:px-8">
        <div className="pointer-events-none absolute -top-20 -right-20 w-80 h-80 rounded-full bg-secondary/10" />
        <div className="pointer-events-none absolute -bottom-12 -left-12 w-56 h-56 rounded-full bg-white/5" />
        <div className="relative max-w-4xl mx-auto text-center">
          <span className="inline-block bg-secondary/20 text-mint px-3 py-1 text-[10px] font-bold uppercase tracking-widest rounded mb-5">
            {t("eyebrow")}
          </span>
          <h1 className="font-headline text-4xl sm:text-5xl md:text-6xl font-extrabold text-white tracking-tighter leading-none mb-4">
            {t("titleA")}
            <br />
            <span className="text-mint">{t("titleB")}</span>
          </h1>
          <p className="text-white/70 text-sm mt-4 max-w-xl mx-auto leading-relaxed">
            {t("subtitle")}
          </p>
        </div>
      </section>

      
      <section className="max-w-5xl mx-auto px-4 sm:px-8 -mt-6 relative z-10">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {CONTACT_INFO.map((c) => (
            <div
              key={c.key}
              className="bg-white rounded-2xl border border-primary/5 shadow-md p-5 flex items-center gap-4"
            >
              <div className="w-10 h-10 rounded-xl bg-secondary/10 flex items-center justify-center shrink-0">
                {(() => { const Icon = iconMap[c.icon] ?? MdCategory; return <Icon className="text-xl text-secondary" />; })()}
              </div>
              <div>
                <p className="font-bold text-primary text-sm">{t(`info.${c.key}.label`)}</p>
                <p className="text-[11px] text-primary/70 mt-0.5">{t(`info.${c.key}.value`)}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      
      <section className="max-w-5xl mx-auto px-4 sm:px-8 mt-14">
        <div className="mb-6">
          <span className="text-[10px] font-bold uppercase tracking-widest text-secondary">
            {t("browse")}
          </span>
          <h2 className="font-headline text-2xl font-extrabold text-primary tracking-tighter">
            {t("categoriesTitle")}
          </h2>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
          {CATEGORIES.map((c) => (
            <div
              key={c.key}
              className="group bg-white rounded-2xl border border-primary/5 shadow-sm hover:shadow-md hover:border-secondary/20 transition-all p-6 cursor-pointer"
            >
              <div className="flex items-start gap-4">
                <div className="w-10 h-10 rounded-xl bg-primary group-hover:bg-secondary transition-colors flex items-center justify-center shrink-0">
                  <NamedIcon name={c.icon} className="text-xl text-mint group-hover:text-white" />
                </div>
                <div>
                  <p className="font-bold text-primary text-sm">{t(`categories.${c.key}.label`)}</p>
                  <p className="text-[11px] text-primary/70 mt-0.5 leading-snug">
                    {t(`categories.${c.key}.desc`)}
                  </p>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      
      <section className="max-w-5xl mx-auto px-4 md:px-8 mt-14">
        <div className="flex items-center justify-between mb-6">
          <div>
            <span className="text-[10px] font-bold uppercase tracking-widest text-secondary">
              {t("quick")}
            </span>
            <h2 className="font-headline text-2xl font-extrabold text-primary tracking-tighter">
              {t("common")}
            </h2>
          </div>
          <Link
            href="/faq"
            className="text-[13px] sm:text-sm text-secondary font-semibold hover:underline flex items-center gap-1"
          >
            {t("allFaqs")}
            <MdArrowForward className="text-base" />
          </Link>
        </div>
        <div className="space-y-3">
          {FAQ_KEYS.map((key, i) => (
            <div
              key={i}
              className={`bg-white rounded-2xl border overflow-hidden shadow-sm transition-all ${open === i ? "border-secondary/20 shadow-md" : "border-primary/5"}`}
            >
              <button
                type="button"
                onClick={() => setOpen(open === i ? null : i)}
                className="flex justify-between items-center w-full text-left px-7 py-5 gap-4"
              >
                <div className="flex items-center gap-4">
                  <span
                    className={`shrink-0 w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold font-headline transition-colors ${open === i ? "bg-secondary text-white" : "bg-secondary/10 text-secondary"}`}
                  >
                    {formatNumber(i + 1, locale, { minimumIntegerDigits: 2 })}
                  </span>
                  <span className="font-bold text-primary text-sm">
                    {t(`faqs.${key}.q`)}
                  </span>
                </div>
                <MdExpandMore className="text-primary/30 shrink-0 group-open:rotate-180 transition-transform duration-300" />
              </button>
              {open === i && (
                <div className="px-7 pb-6 border-t border-primary/5">
                  <p className="text-primary/70 text-xs sm:text-sm leading-relaxed pt-4">
                    {t(`faqs.${key}.a`, { starter: formatNumber(WORKER_INITIAL_COINS, locale) })}
                  </p>
                </div>
              )}
            </div>
          ))}
        </div>
      </section>

      
      <section className="max-w-5xl mx-auto px-4 sm:px-8 mt-14">
        <div className="grid md:grid-cols-5 gap-8">
          
          <div className="md:col-span-3">
            <div className="mb-6">
              <span className="text-[10px] font-bold uppercase tracking-widest text-secondary">
                {t("touch")}
              </span>
              <h2 className="font-headline text-2xl font-extrabold text-primary tracking-tighter">
                {t("formTitle")}
              </h2>
            </div>

            {sent ? (
              <div className="bg-green-50 border border-green-200 rounded-2xl p-10 text-center">
                <MdCheckCircle className="text-secondary text-3xl" />
                <p className="font-bold text-primary mb-1">{tc("sentTitle")}</p>
                <p className="text-sm text-primary/70">
                  {t("sentBody")}
                </p>
                <button
                  onClick={() => {
                    setSent(false);
                    reset();
                  }}
                  className="mt-6 text-sm text-secondary font-semibold hover:underline"
                >
                  {tc("another")}
                </button>
              </div>
            ) : (
              <form
                method="post"
                onSubmit={handleSubmit(onSend)}
                noValidate
                className="bg-white rounded-2xl border border-primary/5 shadow-sm p-7 space-y-5"
              >
                <div className="grid sm:grid-cols-2 gap-5">
                  <div>
                    <label
                      htmlFor="support-name"
                      className="block text-[10px] font-bold uppercase tracking-widest text-primary/70 mb-2"
                    >
                      {t("name")}
                    </label>
                    <input
                      id="support-name"
                      {...register("name")}
                      type="text"
                      placeholder={t("namePlaceholder")}
                      className="w-full border border-primary/10 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-secondary/30 transition"
                    />
                    {errors.name && (
                      <p className="text-red-700 text-xs mt-1">
                        {v(errors.name.message)}
                      </p>
                    )}
                  </div>
                  <div>
                    <label
                      htmlFor="support-email"
                      className="block text-[10px] font-bold uppercase tracking-widest text-primary/70 mb-2"
                    >
                      {t("email")}
                    </label>
                    <input
                      id="support-email"
                      {...register("email")}
                      type="email"
                      placeholder="your@email.com"
                      className="w-full border border-primary/10 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-secondary/30 transition"
                    />
                    {errors.email && (
                      <p className="text-red-700 text-xs mt-1">
                        {v(errors.email.message)}
                      </p>
                    )}
                  </div>
                </div>
                <div>
                  <label
                    htmlFor="support-subject"
                    className="block text-[10px] font-bold uppercase tracking-widest text-primary/70 mb-2"
                  >
                    {t("category")}
                  </label>
                  <select
                    id="support-subject"
                    {...register("subject")}
                    className="w-full border border-primary/10 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-secondary/30 transition text-primary bg-white"
                  >
                    <option value="">{t("selectCategory")}</option>
                    {CATEGORIES.map((c) => (
                      <option key={c.key} value={c.label}>
                        {t(`categories.${c.key}.label`)}
                      </option>
                    ))}
                  </select>
                  {errors.subject && (
                    <p className="text-red-700 text-xs mt-1">
                      {v(errors.subject.message)}
                    </p>
                  )}
                </div>
                <div>
                  <label
                    htmlFor="support-message"
                    className="block text-[10px] font-bold uppercase tracking-widest text-primary/70 mb-2"
                  >
                    {tc("message")}
                  </label>
                  <textarea
                    id="support-message"
                    {...register("message")}
                    rows={5}
                    placeholder={t("messagePlaceholder")}
                    className="w-full border border-primary/10 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-secondary/30 resize-none transition"
                  />
                  {errors.message && (
                    <p className="text-red-700 text-xs mt-1">
                      {v(errors.message.message)}
                    </p>
                  )}
                </div>
                {submitError && (
                  <p className="text-red-700 text-xs">{submitError}</p>
                )}
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full bg-primary text-white py-3.5 rounded-xl font-bold text-xs sm:text-sm hover:bg-primary/90 transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  <MdSend className="text-sm" />
                  {loading ? tc("sending") : tc("send")}
                </button>
              </form>
            )}
          </div>

          
          <div className="md:col-span-2 space-y-5">
            <div className="bg-secondary/5 border border-secondary/20 rounded-2xl p-6">
              <MdTipsAndUpdates className="text-secondary text-2xl" />
              <p className="font-bold text-primary mb-2 text-lg">
                {t("before")}
              </p>
              <p className="text-xs sm:text-sm text-primary/70 leading-relaxed">
                {t("beforeBody")}
              </p>
              <Link
                href="/faq"
                className="inline-flex items-center gap-1 mt-4 text-sm text-secondary font-semibold hover:underline"
              >
                {tc("faq")}
                <MdArrowForward className="text-base" />
              </Link>
            </div>

            <div className="bg-white rounded-2xl border border-primary/5 shadow-sm p-6 space-y-4">
              <p className="font-bold text-primary text-sm">{t("links")}</p>
              {USEFUL_LINKS.map((l) => (
                <Link
                  key={l.href}
                  href={l.href}
                  className="flex items-center gap-3 text-sm text-primary/70 hover:text-primary transition-colors group"
                >
                  <NamedIcon name={l.icon} className="text-secondary text-xl" />
                  {t(`usefulLinks.${l.key}`)}
                  <MdArrowForward className="text-base" />
                </Link>
              ))}
            </div>

            <div className="bg-primary rounded-2xl p-6">
              <MdSchedule className="text-secondary text-2xl" />
              <p className="font-bold text-white text-sm mb-1">{t("responseTitle")}</p>
              <p className="text-white/70 text-xs sm:text-sm leading-relaxed">
                {t("responseBody")}
              </p>
            </div>
          </div>
        </div>
      </section>

      <MyTickets />
    </main>
  );
}



