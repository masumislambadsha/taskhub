"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import CopyButton from "@/components/CopyButton";

export const inputLook = "w-full px-4 py-3 rounded-lg border border-primary/20 bg-background focus:outline-none focus:ring-2 focus:ring-secondary/30 text-sm";
export const labelLook = "block text-xs font-bold uppercase tracking-widest text-primary/70 mb-1.5";
export const primaryLook = "px-4 py-2.5 rounded-lg bg-primary text-white text-sm font-semibold disabled:opacity-60";
export const quietLook = "px-3 py-1.5 rounded-lg border border-primary/20 text-xs font-semibold text-primary hover:border-secondary disabled:opacity-60";
export const dangerLook = "px-3 py-1.5 rounded-lg border border-red-200 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-60";

export function Card({ title, body, children }: { title: string; body: string; children: ReactNode }) {
  return (
    <section className="bg-white rounded-xl border border-primary/5 shadow-sm p-5 space-y-5">
      <div>
        <h2 className="font-headline text-lg font-bold text-primary">{title}</h2>
        <p className="text-sm text-primary/70 mt-1 max-w-2xl">{body}</p>
      </div>
      {children}
    </section>
  );
}

/** A choice of things in plain words, each with the name it has in the API. */
export function Choices({ legend, name, options, checked }: { legend: string; name: string; options: { value: string; text: string }[]; checked: (value: string) => boolean }) {
  return (
    <fieldset>
      <legend className={labelLook}>{legend}</legend>
      <div className="grid gap-x-6 sm:grid-cols-2">
        {options.map((o) => (
          <label key={o.value} className="flex items-start gap-3 py-2 text-sm text-primary">
            <input type="checkbox" name={name} value={o.value} defaultChecked={checked(o.value)} className="mt-0.5 h-4 w-4 shrink-0 accent-secondary" />
            <span className="min-w-0">
              {o.text} <code lang="en" className="block text-xs text-primary/70">{o.value}</code>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** Code to copy. It is English in every language. */
export function Code({ children }: { children: string }) {
  const t = useTranslations("buyerDeveloper");
  return (
    <div className="space-y-2">
      <pre lang="en" className="rounded-lg bg-background p-3 text-xs font-mono text-primary whitespace-pre-wrap break-all">{children}</pre>
      <CopyButton text={children} copy={t("copy")} copied={t("copied")} />
    </div>
  );
}

/** A secret the server shows only once. It stays on the screen until the reader says it is saved. Give it the secret as `key`, so that a second one brings the reader back to it. */
export function OneTime({ title, body, value, children, onDone }: { title: string; body: string; value: string; children?: ReactNode; onDone: () => void }) {
  const t = useTranslations("buyerDeveloper");
  const heading = useRef<HTMLHeadingElement>(null);
  // It appears after a button was pressed, somewhere else on the page: bring the reader to it.
  useEffect(() => heading.current?.focus(), []);
  return (
    <div className="rounded-xl border-2 border-secondary/40 p-4 space-y-4">
      <div>
        <h3 ref={heading} tabIndex={-1} className="font-semibold text-primary focus:outline-none">{title}</h3>
        <p className="text-sm text-primary/70 mt-1">{body}</p>
      </div>
      <Code>{value}</Code>
      {children}
      <button type="button" onClick={onDone} className={primaryLook}>
        {t("saved")}
      </button>
    </div>
  );
}
