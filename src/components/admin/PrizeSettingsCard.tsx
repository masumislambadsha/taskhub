"use client";

import { useEffect, useState } from "react";
import axios from "axios";
import toast from "react-hot-toast";
import { useTranslations } from "next-intl";
import { useApiError } from "@/lib/use-api-error";
import { useReadOnly } from "@/hooks/useReadOnly";
import type { PrizeSettings } from "@/lib/gamification/prizes";
import { latinDigits } from "@/lib/digits";

interface State {
  settings: PrizeSettings;
  source: "saved" | "default";
  version: number;
}

/** Weekly leaderboard prizes on the settings screen. Saved on its own (its own reason, audit entry and version). */
export default function PrizeSettingsCard() {
  const t = useTranslations("adminSettings.prizes");
  const ts = useTranslations("adminSettings");
  const errorText = useApiError();
  const { readOnly } = useReadOnly();
  const [state, setState] = useState<State | null>(null);
  const [enabled, setEnabled] = useState(false);
  const [list, setList] = useState("");
  const [minCoins, setMinCoins] = useState("");
  const [reason, setReason] = useState("");
  const [fields, setFields] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  function apply(s: State) {
    setState(s);
    setEnabled(s.settings.enabled);
    setList(s.settings.prizes.join(", "));
    setMinCoins(String(s.settings.minWeeklyCoins));
    setReason("");
    setFields({});
  }
  useEffect(() => {
    axios.get<State>("/api/v1/admin/settings/prizes").then((r) => apply(r.data), () => {});
  }, []);
  if (!state) return null;

  async function submit(action: "save" | "reset") {
    if (!state) return;
    setBusy(true);
    setFields({});
    try {
      const prizes = latinDigits(list).split(",").map((v) => (v.trim() === "" ? NaN : Number(v.trim())));
      const res =
        action === "save"
          ? await axios.put<State>("/api/v1/admin/settings/prizes", { settings: { enabled, prizes, minWeeklyCoins: minCoins.trim() === "" ? NaN : Number(latinDigits(minCoins)) }, version: state.version, reason })
          : await axios.delete<State>("/api/v1/admin/settings/prizes", { data: { version: state.version, reason } });
      apply(res.data);
      toast.success(t(action === "save" ? "saved" : "resetDone"));
    } catch (e) {
      if (axios.isAxiosError(e) && e.response?.data?.fields) setFields(e.response.data.fields as Record<string, string>);
      toast.error(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  const err = (k: string) => (fields[k] ? <p className="mt-2 text-sm text-red-600" role="alert" data-testid={`error-prize-${k}`}>{fields[k]}</p> : null);
  const reasonOk = reason.trim().length >= 5;
  const box = "mt-1 w-full rounded-lg border border-primary/15 bg-white px-3 py-2 text-primary disabled:opacity-60";

  return (
    <section className="rounded-xl border border-primary/10 bg-white p-5" data-testid="prize-settings">
      <h2 className="font-semibold text-primary">{t("title")}</h2>
      <p className="mb-3 text-sm text-primary/70">{t("help")}</p>
      <p className="mb-3 text-xs text-primary/70" data-testid="prize-state">{state.settings.enabled ? t("on") : t("off")}</p>
      <label className="mb-4 flex items-center gap-2 text-sm text-primary">
        <input type="checkbox" data-testid="prize-enabled" checked={enabled} disabled={readOnly || busy} onChange={(e) => setEnabled(e.target.checked)} />
        {t("enabled")}
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block text-sm">
          <span className="text-primary/80">{t("list")}</span>
          <input data-testid="prize-list" value={list} disabled={readOnly || busy} onChange={(e) => setList(e.target.value)} className={box} />
          <span className="mt-1 block text-xs text-primary/70">{t("listHint")}</span>
          {err("prizes")}
        </label>
        <label className="block text-sm">
          <span className="text-primary/80">{t("minCoins")}</span>
          <input data-testid="prize-min" inputMode="numeric" value={minCoins} disabled={readOnly || busy} onChange={(e) => setMinCoins(e.target.value)} className={box} />
          {err("minWeeklyCoins")}
        </label>
      </div>
      <label className="mt-4 block text-sm">
        <span className="font-semibold text-primary">{ts("reason.label")}</span>
        <textarea data-testid="prize-reason" value={reason} disabled={readOnly || busy} onChange={(e) => setReason(e.target.value)} rows={2} maxLength={300} className={box} />
      </label>
      {err("reason")}
      <div className="mt-4 flex flex-wrap gap-3">
        <button type="button" data-testid="prize-save" onClick={() => submit("save")} disabled={readOnly || busy || !reasonOk} title={readOnly ? ts("readOnlyTitle") : undefined} className="rounded-lg bg-primary px-5 py-2 text-sm font-bold text-white disabled:opacity-50">
          {t("save")}
        </button>
        <button type="button" data-testid="prize-reset" onClick={() => submit("reset")} disabled={readOnly || busy || !reasonOk || state.source === "default"} title={readOnly ? ts("readOnlyTitle") : undefined} className="rounded-lg border border-primary/20 px-5 py-2 text-sm font-semibold text-primary disabled:opacity-50">
          {t("reset")}
        </button>
      </div>
    </section>
  );
}
