"use client";

import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { formatNumber } from "@/lib/format";
import type { Locale } from "@/i18n/config";

interface AiCheck {
  verdict: "pass" | "fail" | "unsure";
  confidence: number;
  problems: string[];
  requirements: Array<{ requirement: string; met: boolean; evidence: string }>;
  username: { visible: string; stated: string } | null;
}

const VERDICT = { pass: "text-emerald-700", fail: "text-amber-700", unsure: "text-primary/70" };

/** What our own checks say about the worker's proof: the AI's reading of the screenshot, and whether it looks like a copy. */
export default function ProofHints({ aiCheck, copied }: { aiCheck: AiCheck | null; copied: boolean }) {
  const t = useTranslations("adminDisputes");
  const locale = useLocale() as Locale;
  return (
    <div className="mt-2 rounded-lg bg-primary/5 p-3 space-y-1 text-xs text-primary/70" data-testid="proof-hints">
      {copied && (
        <p className="font-semibold text-red-700">
          {t("copied")} · <Link href="/admin/fraud" className="underline">{t("copiedLink")}</Link>
        </p>
      )}
      {!aiCheck ? (
        <p>{t("ai.none")}</p>
      ) : (
        <>
          <p>
            <b className="text-primary">{t("ai.title")}</b>{" "}
            <span className={`font-semibold ${VERDICT[aiCheck.verdict]}`}>
              {t(`ai.${aiCheck.verdict}`, { sure: formatNumber(aiCheck.confidence, locale, { style: "percent", maximumFractionDigits: 0 }) })}
            </span>
          </p>
          {aiCheck.requirements.map((r, i) => (
            <p key={i}>
              <b>{t(r.met ? "ai.met" : "ai.notMet")}</b> {r.requirement}
              {r.evidence && ` (${r.evidence})`}
            </p>
          ))}
          {aiCheck.problems.map((p, i) => (
            <p key={i} className="text-amber-700">{p}</p>
          ))}
          {aiCheck.username && <p className="text-amber-700">{t("ai.username", aiCheck.username)}</p>}
          <p>{t("ai.note")}</p>
        </>
      )}
    </div>
  );
}
