"use client";

import { MdCalendarToday, MdExpandLess, MdExpandMore } from 'react-icons/md';

import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { useState, useRef, useEffect } from "react";
import { useLocale, useTranslations } from "next-intl";
import { formatDate } from "@/lib/format";
import type { Locale } from "@/i18n/config";
import DateInput from "@/components/ui/DateInput";

const PRESETS = ["today", "yesterday", "7d", "30d", "90d", "12m", "mtd", "ytd", "custom"];

export default function StatsDateFilter() {
  const t = useTranslations("adminStats.filter");
  const locale = useLocale() as Locale;
  const getPresetLabel = (value: string) => t(PRESETS.includes(value) ? value : "30d");
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const preset = searchParams.get("preset") ?? "30d";
  const fromParam = searchParams.get("from") ?? "";
  const toParam = searchParams.get("to") ?? "";

  const [open, setOpen] = useState(false);
  const [localPreset, setLocalPreset] = useState(preset);
  const [from, setFrom] = useState(fromParam);
  const [to, setTo] = useState(toParam);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node))
        setOpen(false);
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  function apply(p: string, f?: string, t?: string) {
    const params = new URLSearchParams(searchParams.toString());
    params.set("preset", p);
    if (p === "custom") {
      if (f) params.set("from", f);
      if (t) params.set("to", t);
    } else {
      params.delete("from");
      params.delete("to");
    }
    router.push(`${pathname}?${params.toString()}`);
    setOpen(false);
  }

  function handlePresetClick(value: string) {
    setLocalPreset(value);
    if (value !== "custom") apply(value);
  }

  const displayLabel =
    preset === "custom" && fromParam && toParam
      ? `${formatDate(fromParam, locale)} – ${formatDate(toParam, locale)}`
      : getPresetLabel(preset);

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-2 px-4 py-2 bg-white border border-primary/10 rounded-lg text-xs sm:text-sm text-primary/70 shadow-sm hover:border-primary/30 transition-colors"
      >
        <MdCalendarToday
          className="text-primary/70"
          style={{ fontSize: "16px" }}
        />
        <span className="font-medium">{displayLabel}</span>
        {open ? (
          <MdExpandLess
            className="text-primary/70"
            style={{ fontSize: "16px" }}
          />
        ) : (
          <MdExpandMore
            className="text-primary/70"
            style={{ fontSize: "16px" }}
          />
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-full mt-2 z-50 bg-white border border-primary/10 rounded-xl shadow-xl w-72 overflow-hidden">
          <div className="p-2">
            {PRESETS.filter((p) => p !== "custom").map((p) => (
              <button
                key={p}
                onClick={() => handlePresetClick(p)}
                className={`w-full text-left px-4 py-2.5 rounded-lg text-sm transition-colors ${
                  localPreset === p && preset !== "custom"
                    ? "bg-primary text-white font-semibold"
                    : "text-primary/70 hover:bg-slate-50"
                }`}
              >
                {t(p)}
              </button>
            ))}
          </div>

          <div className="border-t border-primary/5 p-4">
            <p className="text-[10px] uppercase tracking-widest font-bold text-primary/70 mb-3">
              {t("custom")}
            </p>
            <div className="flex flex-col gap-4">
              <div className="space-y-1">
                <span className="block text-sm font-medium text-primary">{t("from")}</span>
                <DateInput
                  label={t("startDate")}
                  value={from}
                  onChange={(date) => {
                    setFrom(date);
                    setLocalPreset("custom");
                  }}
                />
              </div>

              <div className="space-y-1">
                <span className="block text-sm font-medium text-primary">{t("to")}</span>
                <DateInput
                  label={t("endDate")}
                  value={to}
                  onChange={(date) => {
                    setTo(date);
                    setLocalPreset("custom");
                  }}
                />
              </div>
              <button
                onClick={() => apply("custom", from, to)}
                disabled={!from || !to}
                className="mt-1 w-full bg-primary text-white text-sm font-semibold py-2 rounded-lg disabled:opacity-40 hover:bg-primary/90 transition-colors"
              >
                {t("apply")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
