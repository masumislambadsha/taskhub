"use client";

import { NextIntlClientProvider, useLocale, useMessages, useTimeZone } from "next-intl";

/** Adds a route group's message namespaces (see src/i18n/scopes.ts) to the ones the root layout sent. */
export default function ScopedMessages({ messages, children }: { messages: Record<string, unknown>; children: React.ReactNode }) {
  const outer = useMessages();
  const locale = useLocale();
  const timeZone = useTimeZone();
  return (
    <NextIntlClientProvider locale={locale} timeZone={timeZone} messages={{ ...outer, ...messages }}>
      {children}
    </NextIntlClientProvider>
  );
}
