"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import axios from "axios";
import toast from "react-hot-toast";
import { useTranslations } from "next-intl";
import { latinDigits } from "@/lib/digits";
import { useApiError } from "@/lib/use-api-error";

interface Setup {
  manualKey: string;
  qrDataUrl: string;
}

/** Switches the two-step code for withdrawals on and off (the worker's settings page). */
export default function WithdrawalCode() {
  const t = useTranslations("settings.code");
  const errorText = useApiError();
  const qc = useQueryClient();
  const [setup, setSetup] = useState<Setup | null>(null);
  const [recovery, setRecovery] = useState<string[] | null>(null);
  const [code, setCode] = useState("");
  const status = useQuery({ queryKey: ["worker-mfa"], queryFn: () => axios.get<{ on: boolean }>("/api/v1/worker/mfa").then((r) => r.data) });
  const failed = (err: unknown) => toast.error(errorText(err));

  const start = useMutation({ mutationFn: () => axios.post<Setup>("/api/v1/worker/mfa"), onSuccess: (r) => setSetup(r.data), onError: failed });
  const confirm = useMutation({
    mutationFn: () => axios.put<{ recoveryCodes: string[] }>("/api/v1/worker/mfa", { code: latinDigits(code) }),
    onSuccess: (r) => {
      setRecovery(r.data.recoveryCodes);
      setSetup(null);
      setCode("");
      qc.invalidateQueries({ queryKey: ["worker-mfa"] });
    },
    onError: failed,
  });
  const off = useMutation({
    mutationFn: () => axios.delete("/api/v1/worker/mfa", { data: { code: latinDigits(code) } }),
    onSuccess: () => {
      setCode("");
      setRecovery(null);
      toast.success(t("offDone"));
      qc.invalidateQueries({ queryKey: ["worker-mfa"] });
    },
    onError: failed,
  });

  const button = "px-6 py-2.5 rounded-lg font-semibold text-sm bg-primary text-white hover:bg-primary/90 disabled:opacity-60";
  const codeForm = (label: string, submit: string, run: () => void, busy: boolean) => (
    <form
      method="post"
      onSubmit={(e) => {
        e.preventDefault();
        run();
      }}
      className="flex flex-wrap items-end gap-3"
    >
      <label className="flex flex-col gap-1 text-xs text-primary/70">
        {label}
        <input
          value={code}
          onChange={(e) => setCode(e.target.value)}
          required
          maxLength={32}
          autoComplete="one-time-code"
          className="px-3 py-2 rounded-lg border border-primary/20 bg-background text-sm text-primary tracking-widest"
        />
      </label>
      <button type="submit" disabled={busy} className={button}>
        {submit}
      </button>
    </form>
  );

  if (status.isError) return <p className="text-sm text-red-700">{errorText(status.error)}</p>;
  if (!status.data) return <p className="text-sm text-primary/70">{t("loading")}</p>;

  return (
    <div className="space-y-4 text-sm text-primary">
      {recovery && (
        <div className="rounded-lg bg-amber-50 text-amber-900 px-4 py-3 space-y-2">
          <p className="font-semibold">{t("recoveryTitle")}</p>
          <p className="text-xs">{t("recoveryBody")}</p>
          <ul lang="en" className="grid grid-cols-2 gap-1 font-mono text-sm">
            {recovery.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
          <button type="button" onClick={() => setRecovery(null)} className="underline text-xs">
            {t("saved")}
          </button>
        </div>
      )}
      {status.data.on ? (
        <>
          <p className="font-semibold text-secondary">{t("on")}</p>
          {codeForm(t("codeToTurnOff"), t("turnOff"), () => off.mutate(), off.isPending)}
        </>
      ) : setup ? (
        <>
          <p>{t("scan")}</p>
          {/* A data URL made by the server: nothing to optimize. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={setup.qrDataUrl} alt={t("qrAlt")} width={180} height={180} className="rounded-lg border border-primary/10" />
          <p className="text-xs text-primary/70 break-all">
            {t("manual")} <code lang="en">{setup.manualKey}</code>
          </p>
          {codeForm(t("codeFromApp"), t("confirm"), () => confirm.mutate(), confirm.isPending)}
        </>
      ) : (
        <>
          <p className="text-primary/70">{t("off")}</p>
          <button type="button" onClick={() => start.mutate()} disabled={start.isPending} className={button}>
            {t("turnOn")}
          </button>
        </>
      )}
    </div>
  );
}
