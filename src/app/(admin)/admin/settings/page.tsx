"use client";

import { useEffect, useState } from "react";
import axios from "axios";
import toast from "react-hot-toast";
import { useLocale, useTranslations } from "next-intl";
import { useApiError } from "@/lib/use-api-error";
import { formatDateTime, formatNumber } from "@/lib/format";
import { latinDigits } from "@/lib/digits";
import type { Locale } from "@/i18n/config";
import { useReadOnly } from "@/hooks/useReadOnly";
import type { EconomySettings } from "@/lib/app-settings";
import PrizeSettingsCard from "@/components/admin/PrizeSettingsCard";

interface State {
  settings: EconomySettings;
  defaults: EconomySettings;
  source: "saved" | "default";
  version: number;
  updatedAt: string | null;
}

/** The form keeps every number as typed text, so a half-typed value is not rewritten under the cursor. */
type Form = { caps: string[]; daily: string; weekly: string; mult: string[]; mins: string[] };
const toForm = (s: EconomySettings): Form => ({
  caps: s.dailyEarningCaps.map(String),
  daily: String(s.withdrawalDailyLimit),
  weekly: String(s.withdrawalWeeklyLimit),
  mult: s.withdrawalMultipliers.map(String),
  mins: s.levelMins.map(String),
});
const num = (v: string) => (v.trim() === "" ? NaN : Number(latinDigits(v)));
const toSettings = (f: Form) => ({
  dailyEarningCaps: f.caps.map(num),
  withdrawalDailyLimit: num(f.daily),
  withdrawalWeeklyLimit: num(f.weekly),
  withdrawalMultipliers: f.mult.map(num),
  levelMins: f.mins.map(num),
});

export default function AdminSettingsPage() {
  const t = useTranslations("adminSettings");
  const errorText = useApiError();
  const locale = useLocale() as Locale;
  const { readOnly } = useReadOnly();
  const [state, setState] = useState<State | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [reason, setReason] = useState("");
  const [fields, setFields] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [loadError, setLoadError] = useState("");

  function apply(next: State) {
    setState(next);
    setForm(toForm(next.settings));
    setReason("");
    setFields({});
  }

  useEffect(() => {
    axios
      .get<State>("/api/v1/admin/settings")
      .then((r) => apply(r.data))
      .catch((e) => setLoadError(errorText(e)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (loadError) return <p className="text-sm text-red-600">{loadError}</p>;
  if (!state || !form) return <p className="text-sm text-primary/70">{t("loading")}</p>;

  const setAt = (key: "caps" | "mult" | "mins", i: number, v: string) => setForm({ ...form, [key]: form[key].map((x, j) => (j === i ? v : x)) });

  async function submit(action: "save" | "reset") {
    if (!state || !form) return;
    setBusy(true);
    setFields({});
    try {
      const res =
        action === "save"
          ? await axios.put<State>("/api/v1/admin/settings", { settings: toSettings(form), version: state.version, reason })
          : await axios.delete<State>("/api/v1/admin/settings", { data: { version: state.version, reason } });
      apply(res.data);
      toast.success(t(action === "save" ? "saved" : "resetDone"));
    } catch (e) {
      if (axios.isAxiosError(e) && e.response?.data?.fields) setFields(e.response.data.fields as Record<string, string>);
      toast.error(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  const reasonOk = reason.trim().length >= 5;
  const input = (label: string, value: string, onChange: (v: string) => void, id: string, hint?: string) => (
    <label className="block text-sm" key={id}>
      <span className="text-primary/80">{label}</span>
      <input
        id={id}
        data-testid={id}
        inputMode="decimal"
        value={value}
        disabled={readOnly || busy}
        onChange={(e) => onChange(e.target.value)}
        className="mt-1 w-full rounded-lg border border-primary/15 bg-white px-3 py-2 text-primary disabled:opacity-60"
      />
      {hint ? <span className="mt-1 block text-xs text-primary/70">{hint}</span> : null}
    </label>
  );
  const levelLabel = (i: number) => t("level", { n: formatNumber(i, locale) });
  const fieldError = (key: string) => (fields[key] ? <p className="mt-2 text-sm text-red-600" role="alert" data-testid={`error-${key}`}>{fields[key]}</p> : null);

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="font-headline text-2xl font-bold text-primary">{t("title")}</h1>
        <p className="mt-1 text-sm text-primary/70">{t("subtitle")}</p>
        <p className="mt-2 text-xs text-primary/70" data-testid="settings-source">
          {state.source === "saved" && state.updatedAt ? t("sourceSaved", { when: formatDateTime(state.updatedAt, locale) }) : t("sourceDefault")}
        </p>
      </div>

      <section className="rounded-xl border border-primary/10 bg-white p-5">
        <h2 className="font-semibold text-primary">{t("caps.title")}</h2>
        <p className="mb-3 text-sm text-primary/70">{t("caps.help")}</p>
        <div className="grid gap-4 sm:grid-cols-4">{form.caps.map((v, i) => input(levelLabel(i), v, (x) => setAt("caps", i, x), `cap-${i}`))}</div>
        {fieldError("dailyEarningCaps")}
      </section>

      <section className="rounded-xl border border-primary/10 bg-white p-5">
        <h2 className="font-semibold text-primary">{t("withdrawal.title")}</h2>
        <p className="mb-3 text-sm text-primary/70">{t("withdrawal.help")}</p>
        <div className="grid gap-4 sm:grid-cols-2">
          {input(t("withdrawal.daily"), form.daily, (v) => setForm({ ...form, daily: v }), "withdrawal-daily")}
          {input(t("withdrawal.weekly"), form.weekly, (v) => setForm({ ...form, weekly: v }), "withdrawal-weekly")}
        </div>
        {fieldError("withdrawalDailyLimit")}
        {fieldError("withdrawalWeeklyLimit")}
        <h3 className="mb-2 mt-5 text-sm font-semibold text-primary">{t("multipliers.title")}</h3>
        <div className="grid gap-4 sm:grid-cols-4">{form.mult.map((v, i) => input(levelLabel(i), v, (x) => setAt("mult", i, x), `mult-${i}`))}</div>
        {fieldError("withdrawalMultipliers")}
      </section>

      <section className="rounded-xl border border-primary/10 bg-white p-5">
        <h2 className="font-semibold text-primary">{t("levels.title")}</h2>
        <p className="mb-3 text-sm text-primary/70">{t("levels.help")}</p>
        <div className="grid gap-4 sm:grid-cols-3">{form.mins.map((v, i) => input(t("levels.starts", { n: formatNumber(i + 1, locale) }), v, (x) => setAt("mins", i, x), `min-${i + 1}`))}</div>
        {fieldError("levelMins")}
      </section>

      <section className="rounded-xl border border-primary/10 bg-white p-5">
        <label className="block text-sm">
          <span className="font-semibold text-primary">{t("reason.label")}</span>
          <textarea
            data-testid="settings-reason"
            value={reason}
            disabled={readOnly || busy}
            onChange={(e) => setReason(e.target.value)}
            rows={2}
            maxLength={300}
            className="mt-1 w-full rounded-lg border border-primary/15 bg-white px-3 py-2 text-primary"
          />
          <span className="mt-1 block text-xs text-primary/70">{t("reason.help")}</span>
        </label>
        {fieldError("reason")}
        {fieldError("_")}
        <div className="mt-4 flex flex-wrap gap-3">
          <button
            type="button"
            data-testid="settings-save"
            onClick={() => submit("save")}
            disabled={readOnly || busy || !reasonOk}
            title={readOnly ? t("readOnlyTitle") : undefined}
            className="rounded-lg bg-primary px-5 py-2 text-sm font-bold text-white disabled:opacity-50"
          >
            {t("save")}
          </button>
          <button
            type="button"
            data-testid="settings-reset"
            onClick={() => submit("reset")}
            disabled={readOnly || busy || !reasonOk || state.source === "default"}
            title={readOnly ? t("readOnlyTitle") : undefined}
            className="rounded-lg border border-primary/20 px-5 py-2 text-sm font-semibold text-primary disabled:opacity-50"
          >
            {t("reset")}
          </button>
        </div>
        <p className="mt-3 text-xs text-primary/70">{t("stepUpNote")}</p>
      </section>

      <PrizeSettingsCard />
    </div>
  );
}
