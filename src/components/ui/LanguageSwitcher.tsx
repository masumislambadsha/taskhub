"use client";

import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { LOCALES, LOCALE_NAMES, type Locale } from "@/i18n/config";

/** Switches language and refreshes in place, so the reader stays on the same page. */
export default function LanguageSwitcher({ className = "" }: { className?: string }) {
  const locale = useLocale() as Locale;
  const t = useTranslations("common");
  const router = useRouter();
  const [pending, start] = useTransition();

  async function change(next: Locale) {
    if (next === locale) return;
    await fetch("/api/v1/locale", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ locale: next }),
    });
    start(() => router.refresh());
  }

  return (
    <div role="group" aria-label={t("language")} className={`inline-flex rounded-lg border border-primary/15 overflow-hidden text-xs font-semibold ${className}`}>
      {LOCALES.map((l) => (
        <button
          key={l}
          type="button"
          lang={l}
          disabled={pending}
          aria-pressed={l === locale}
          onClick={() => change(l)}
          className={`px-2.5 py-1.5 transition-colors ${l === locale ? "bg-primary text-white" : "text-primary/80 hover:bg-primary/5"}`}
        >
          {LOCALE_NAMES[l]}
        </button>
      ))}
    </div>
  );
}
