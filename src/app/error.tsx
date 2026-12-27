"use client";

import { useEffect } from "react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { MdError, MdRefresh } from "react-icons/md";
import { captureLazily } from "@/lib/sentry-lazy";

/** Shown when a page fails while it is being made. `retry` asks the server for the page again; `reset` would only draw the same failure. */
export default function ErrorPage({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  const t = useTranslations("errorPage");
  useEffect(() => {
    console.error(error);
    // Reported once the Sentry SDK has loaded; nothing happens when Sentry is not configured.
    captureLazily(error);
  }, [error]);

  return (
    <main className="min-h-screen bg-background flex items-center justify-center px-6 py-12">
      <div className="w-full max-w-lg bg-white shadow-xl rounded-xl flex flex-col items-center text-center p-8 md:p-12 border border-primary/5">
        <div className="mb-8 p-4 bg-red-50 rounded-full">
          <MdError className="text-red-600" style={{ fontSize: 64 }} />
        </div>
        <h1 className="font-headline text-3xl md:text-4xl font-extrabold text-primary mb-4 tracking-tight">{t("title")}</h1>
        <p className="text-primary/70 text-lg leading-relaxed mb-10 max-w-sm">{t("body")}</p>
        <div className="flex flex-col sm:flex-row gap-4 w-full justify-center">
          <button
            onClick={retry}
            className="bg-primary text-white px-8 py-3.5 rounded-lg font-semibold flex items-center justify-center gap-2 hover:bg-primary/90 active:scale-95 transition-all shadow-lg"
          >
            <MdRefresh className="text-lg" />
            {t("retry")}
          </button>
          <Link
            href="/"
            className="border border-primary/15 text-primary hover:bg-primary/5 px-8 py-3.5 rounded-lg font-semibold flex items-center justify-center gap-2 transition-all active:scale-95"
          >
            {t("home")}
          </Link>
        </div>
        {error.digest && (
          <p className="mt-10 pt-8 border-t border-primary/5 w-full text-xs text-primary/70">{t("reference", { id: error.digest })}</p>
        )}
      </div>
    </main>
  );
}
