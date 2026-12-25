"use client";

import ScrollArea from "@/components/ui/ScrollArea";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import axios from "axios";
import { useLocale, useTranslations } from "next-intl";
import { useApiError } from "@/lib/use-api-error";
import { formatDate, formatNumber } from "@/lib/format";
import type { Locale } from "@/i18n/config";

interface Totals {
  requests: number;
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  costUsd: number;
}
interface Report {
  from: string;
  days: Array<Totals & { day: string }>;
  features: Array<Totals & { feature: string }>;
  total: Totals;
  budget: { dailyUsd: number; spentTodayUsd: number; usedFraction: number | null; pricesConfigured: boolean };
}

const KNOWN = ["proof-check", "task-writer", "task-policy", "worker-prereview", "help-bot", "navigator", "translate"];

export default function AdminAiSpendPage() {
  const t = useTranslations("adminAiSpend");
  const errorText = useApiError();
  const locale = useLocale() as Locale;
  const [metric, setMetric] = useState<"requests" | "costUsd">("requests");
  const { data, isLoading, error } = useQuery<Report>({
    queryKey: ["admin-ai-spend"],
    queryFn: () => axios.get("/api/v1/admin/ai-spend").then((r) => r.data),
    retry: false,
  });

  const n = (v: number) => formatNumber(v, locale);
  const usd = (v: number) => formatNumber(v, locale, { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 4 });
  const name = (f: string) => (KNOWN.includes(f) ? t(`feature.${f}`) : f);

  if (error) return <p className="text-sm text-red-600">{errorText(error)}</p>;
  if (isLoading || !data) return <p className="text-sm text-primary/70">{t("loading")}</p>;

  const { budget, days, features, total } = data;
  const empty = total.requests === 0;
  const pct = budget.usedFraction === null ? null : Math.round(budget.usedFraction * 100);

  const W = 720;
  const H = 200;
  const PAD = { top: 12, right: 8, bottom: 28, left: 8 };
  const max = Math.max(...days.map((d) => d[metric]), metric === "requests" ? 1 : 0.0001);
  const bw = (W - PAD.left - PAD.right) / days.length;
  const label = (v: number) => (metric === "requests" ? n(v) : usd(v));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-headline text-2xl font-bold text-primary">{t("title")}</h1>
        <p className="text-primary/70 text-sm mt-1">{t("subtitle")}</p>
      </div>

      <div className="bg-white rounded-xl border border-primary/5 shadow-sm p-5 space-y-3">
        <h2 className="font-headline text-lg font-bold text-primary">{t("budgetTitle")}</h2>
        {budget.dailyUsd <= 0 ? (
          <p className="text-sm text-primary/70">{t("budgetUnset")}</p>
        ) : (
          <>
            <p className="text-sm text-primary">
              {t("budgetLine", { spent: usd(budget.spentTodayUsd), budget: usd(budget.dailyUsd), percent: n(pct ?? 0) })}
            </p>
            <div className="h-3 rounded-full bg-primary/10 overflow-hidden" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100, pct ?? 0)}>
              <div className={`h-full ${(pct ?? 0) >= 80 ? "bg-red-500" : "bg-secondary"}`} style={{ width: `${Math.min(100, pct ?? 0)}%` }} />
            </div>
          </>
        )}
        {!budget.pricesConfigured && <p className="text-xs text-amber-700">{t("noPrices")}</p>}
        <p className="text-xs text-primary/70">{t("budgetNote")}</p>
      </div>

      {empty ? (
        <p className="bg-white rounded-xl border border-primary/5 shadow-sm p-6 text-sm text-primary/70">{t("empty")}</p>
      ) : (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {[
              [t("colRequests"), n(total.requests)],
              [t("colInput"), n(total.inputTokens)],
              [t("colOutput"), n(total.outputTokens)],
              [t("colCost"), usd(total.costUsd)],
            ].map(([k, v]) => (
              <div key={k} className="bg-white rounded-xl border border-primary/5 shadow-sm p-4">
                <div className="text-xs text-primary/70">{k}</div>
                <div className="text-xl font-bold text-primary">{v}</div>
              </div>
            ))}
          </div>

          <div className="bg-white rounded-xl border border-primary/5 shadow-sm p-5 space-y-3">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <h2 className="font-headline text-lg font-bold text-primary">{t("chartTitle")}</h2>
              <div className="flex gap-2">
                {(["requests", "costUsd"] as const).map((m) => (
                  <button
                    key={m}
                    onClick={() => setMetric(m)}
                    aria-pressed={metric === m}
                    className={`px-3 py-1.5 rounded-lg text-xs border ${metric === m ? "bg-primary text-white border-primary" : "border-primary/20 text-primary"}`}
                  >
                    {m === "requests" ? t("colRequests") : t("colCost")}
                  </button>
                ))}
              </div>
            </div>
            <svg viewBox={`0 0 ${W} ${H}`} className="w-full" style={{ height: 200 }} role="img" aria-label={t("chartTitle")}>
              {days.map((d, i) => {
                const h = ((H - PAD.top - PAD.bottom) * d[metric]) / max;
                const x = PAD.left + i * bw;
                return (
                  <g key={d.day}>
                    <rect x={x + 1} y={H - PAD.bottom - h} width={Math.max(bw - 2, 1)} height={h} rx={2} fill="#004030" opacity={d[metric] > 0 ? 0.85 : 0.15}>
                      <title>{`${formatDate(`${d.day}T12:00:00+06:00`, locale)}: ${label(d[metric])}`}</title>
                    </rect>
                  </g>
                );
              })}
              <line x1={PAD.left} x2={W - PAD.right} y1={H - PAD.bottom} y2={H - PAD.bottom} stroke="#00403020" />
              <text x={PAD.left} y={H - 8} fontSize="10" fill="#00403099">{formatDate(`${days[0].day}T12:00:00+06:00`, locale, { dateStyle: undefined, month: "short", day: "numeric" })}</text>
              <text x={W - PAD.right} y={H - 8} fontSize="10" textAnchor="end" fill="#00403099">{formatDate(`${days[days.length - 1].day}T12:00:00+06:00`, locale, { dateStyle: undefined, month: "short", day: "numeric" })}</text>
              <text x={W - PAD.right} y={10} fontSize="10" textAnchor="end" fill="#00403099">{t("chartMax", { value: label(max) })}</text>
            </svg>
            <p className="text-xs text-primary/70">{t("chartNote")}</p>
          </div>

          <ScrollArea label={t("title")} className="bg-white rounded-xl border border-primary/5 shadow-sm">
            <h2 className="font-headline text-lg font-bold text-primary p-5 pb-0">{t("byFeature")}</h2>
            <table className="w-full text-sm mt-2">
              <thead>
                <tr className="text-left text-primary/70 border-b border-primary/5">
                  <th className="px-4 py-3">{t("colFeature")}</th>
                  <th className="px-4 py-3">{t("colRequests")}</th>
                  <th className="px-4 py-3">{t("colInput")}</th>
                  <th className="px-4 py-3">{t("colOutput")}</th>
                  <th className="px-4 py-3">{t("colCost")}</th>
                </tr>
              </thead>
              <tbody>
                {features.map((f) => (
                  <tr key={f.feature} className="border-b border-primary/5 last:border-0">
                    <td className="px-4 py-3 font-medium">{name(f.feature)}</td>
                    <td className="px-4 py-3">{n(f.requests)}</td>
                    <td className="px-4 py-3">{n(f.inputTokens)}</td>
                    <td className="px-4 py-3">{n(f.outputTokens)}</td>
                    <td className="px-4 py-3">{usd(f.costUsd)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </ScrollArea>

          <ScrollArea label={t("title")} className="bg-white rounded-xl border border-primary/5 shadow-sm">
            <h2 className="font-headline text-lg font-bold text-primary p-5 pb-0">{t("byDay")}</h2>
            <table className="w-full text-sm mt-2">
              <thead>
                <tr className="text-left text-primary/70 border-b border-primary/5">
                  <th className="px-4 py-3">{t("colDay")}</th>
                  <th className="px-4 py-3">{t("colRequests")}</th>
                  <th className="px-4 py-3">{t("colInput")}</th>
                  <th className="px-4 py-3">{t("colOutput")}</th>
                  <th className="px-4 py-3">{t("colCost")}</th>
                </tr>
              </thead>
              <tbody>
                {[...days].reverse().filter((d) => d.requests > 0).map((d) => (
                  <tr key={d.day} className="border-b border-primary/5 last:border-0">
                    <td className="px-4 py-3 whitespace-nowrap">{formatDate(`${d.day}T12:00:00+06:00`, locale)}</td>
                    <td className="px-4 py-3">{n(d.requests)}</td>
                    <td className="px-4 py-3">{n(d.inputTokens)}</td>
                    <td className="px-4 py-3">{n(d.outputTokens)}</td>
                    <td className="px-4 py-3">{usd(d.costUsd)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </ScrollArea>
        </>
      )}
    </div>
  );
}
