"use client";

import { useQuery } from "@tanstack/react-query";
import axios from "axios";
import { useLocale, useTranslations } from "next-intl";
import { formatNumber } from "@/lib/format";
import type { Locale } from "@/i18n/config";

interface TrustData {
  score: number;
  level: number;
  levelName: string;
  components: Record<string, number>;
  explanation: string[];
  levels: Array<{ level: number; name: string; min: number }>;
}

const PARTS: Array<[string, number]> = [
  ["approvalRate", 40],
  ["volume", 15],
  ["accountAge", 10],
  ["verified", 10],
  ["disputes", 10],
  ["fraud", 15],
];

/** The worker's level and score, with every component, and what would move them up. */
export default function TrustCard() {
  const t = useTranslations("trustCard");
  const locale = useLocale() as Locale;
  const n = (v: number) => formatNumber(v, locale);
  const levelName = (name: string) => (t.has(`levels.${name}`) ? t(`levels.${name}`) : name);
  const { data } = useQuery<TrustData>({
    queryKey: ["trust"],
    queryFn: () => axios.get("/api/v1/user/trust").then((r) => r.data),
    staleTime: 60_000,
  });
  const limits = useQuery<{ cap: number; used: number; remaining: number; resetsAt: string }>({
    queryKey: ["earning-limits"],
    queryFn: () => axios.get("/api/v1/user/earning-limits").then((r) => r.data),
    staleTime: 30_000,
  }).data;
  if (!data) return null;

  return (
    <section className="bg-white rounded-xl border border-primary/5 shadow-sm p-5 space-y-4" aria-label={t("label")}>
      <div className="flex items-baseline justify-between gap-3 flex-wrap">
        <h2 className="font-headline text-lg font-bold text-primary">
          {t("level", { name: levelName(data.levelName) })} <span className="text-primary/50 font-normal">({n(data.score)}/{n(100)})</span>
        </h2>
        <p className="text-xs text-primary/50">
          {data.levels.map((l) => `${levelName(l.name)} ${n(l.min)}+`).join(" · ")}
        </p>
      </div>
      <ul className="text-sm text-primary/70 space-y-1">
        {data.explanation.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
      {limits && (
        <div>
          <div className="flex justify-between text-sm text-primary/70">
            <span>{t("limit")}</span>
            <span>
              {t("usage", { used: n(limits.used), cap: n(limits.cap) })}
            </span>
          </div>
          <div className="h-1.5 rounded-full bg-primary/10 mt-1">
            <div className="h-full rounded-full bg-amber-500" style={{ width: `${Math.min(100, (limits.used / limits.cap) * 100)}%` }} />
          </div>
          <p className="text-xs text-primary/50 mt-1">
            {limits.remaining > 0 ? t("left", { n: n(limits.remaining) }) : t("reached")}
          </p>
        </div>
      )}
      <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 text-sm">
        {PARTS.map(([key, max]) => (
          <div key={key}>
            <div className="flex justify-between text-primary/70">
              <dt>{t(`parts.${key}`)}</dt>
              <dd>
                {n(data.components[key])} / {n(max)}
              </dd>
            </div>
            <div className="h-1.5 rounded-full bg-primary/10 mt-1">
              <div className="h-full rounded-full bg-secondary" style={{ width: `${Math.min(100, (data.components[key] / max) * 100)}%` }} />
            </div>
          </div>
        ))}
      </dl>
    </section>
  );
}
