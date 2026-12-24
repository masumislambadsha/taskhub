"use client";

import { useState } from "react";
import axios from "axios";
import toast from "react-hot-toast";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSession } from "next-auth/react";
import { useTranslations } from "next-intl";
import { isSharedDemoEmail } from "@/lib/demo-accounts";
import { latinDigits } from "@/lib/digits";
import { PAYOUT_METHODS, payoutMethodName } from "@/lib/payout-methods";
import { useApiError } from "@/lib/use-api-error";

interface AppState {
  status: "unverified" | "pending" | "approved" | "rejected";
  attemptsLeft: number;
  rejectionReason: string | null;
  steps: {
    profile: { fullName: string; country: string; birthYear?: number } | null;
    payout: { paymentSystem: "bkash" | "nagad" | "bank"; accountNumber: string } | null;
    skillsNote: string | null;
    idDocument: boolean;
    selfie: boolean;
  };
}

const inputCls = "w-full px-4 py-3 rounded-lg border border-primary/20 bg-background focus:outline-none focus:ring-2 focus:ring-secondary text-primary";

function Section({ title, done, saved, children }: { title: string; done: boolean; saved: string; children: React.ReactNode }) {
  return (
    <section className="bg-white rounded-xl border border-primary/5 shadow-sm p-5 space-y-3">
      <h2 className="font-headline text-lg font-bold text-primary">
        {title} {done && <span className="text-emerald-600 text-sm font-semibold">{saved}</span>}
      </h2>
      {children}
    </section>
  );
}

/** The worker's verification: each step saves on its own, then the whole application is sent for review. */
export default function VerificationPage() {
  const t = useTranslations("verification");
  const tm = useTranslations("payoutMethods");
  const te = useTranslations("errors");
  const errorText = useApiError();
  const sharedDemo = isSharedDemoEmail(useSession().data?.user?.email);
  const qc = useQueryClient();
  const { data } = useQuery<AppState>({
    queryKey: ["worker-application"],
    queryFn: () => axios.get("/api/v1/worker/application").then((r) => r.data),
  });
  const refresh = () => qc.invalidateQueries({ queryKey: ["worker-application"] });
  const [profile, setProfile] = useState({ fullName: "", country: "Bangladesh", birthYear: "" });
  const [payout, setPayout] = useState({ paymentSystem: "bkash", accountNumber: "" });
  const [skills, setSkills] = useState("");

  const saveStep = useMutation({
    mutationFn: (v: { step: string; body: unknown }) => axios.put(`/api/v1/worker/application/step/${v.step}`, v.body),
    onSuccess: () => {
      toast.success(t("saved"));
      refresh();
    },
    onError: (err) => toast.error(errorText(err)),
  });
  const upload = useMutation({
    mutationFn: (v: { kind: "id" | "selfie"; file: File }) => {
      const fd = new FormData();
      fd.append("file", v.file);
      return axios.post(`/api/v1/worker/application/document?kind=${v.kind}`, fd);
    },
    onSuccess: () => {
      toast.success(t("uploaded"));
      refresh();
    },
    onError: (err) => toast.error(errorText(err)),
  });
  const submit = useMutation({
    mutationFn: () => axios.post("/api/v1/worker/application/submit"),
    onSuccess: () => {
      toast.success(t("sentToast"));
      refresh();
    },
    onError: (err) => toast.error(errorText(err)),
  });

  if (!data) return <p className="text-sm text-primary/70">{t("loading")}</p>;
  const editable = data.status === "unverified" || data.status === "rejected";

  return (
    <div className="space-y-6 max-w-2xl">
      <div>
        <h1 className="font-headline text-2xl font-bold text-primary">{t("title")}</h1>
        <p className="text-primary/70 text-sm mt-1">
          {t("intro")}
        </p>
      </div>

      {data.status === "approved" && <p className="rounded-lg bg-emerald-50 text-emerald-800 px-4 py-3 text-sm">{t("approved")}</p>}
      {data.status === "pending" && <p className="rounded-lg bg-amber-50 text-amber-800 px-4 py-3 text-sm">{t("pending")}</p>}
      {data.status === "rejected" && (
        <p className="rounded-lg bg-red-50 text-red-800 px-4 py-3 text-sm">
          {t("rejected", { reason: data.rejectionReason ?? t("noReason"), count: data.attemptsLeft })}
        </p>
      )}

      {editable && sharedDemo && <p className="rounded-lg bg-amber-50 text-amber-800 px-4 py-3 text-sm">{te("DEMO_NO_PERSONAL_DETAILS")}</p>}
      {editable && (
        <fieldset disabled={sharedDemo} className="min-w-0 space-y-6">
          <Section saved={t("savedLabel")} title={t("s1")} done={Boolean(data.steps.profile)}>
            <input className={inputCls} placeholder={t("fullName")} defaultValue={data.steps.profile?.fullName} onChange={(e) => setProfile({ ...profile, fullName: e.target.value })} />
            <input className={inputCls} placeholder={t("country")} defaultValue={data.steps.profile?.country ?? "Bangladesh"} onChange={(e) => setProfile({ ...profile, country: e.target.value })} />
            <input className={inputCls} placeholder={t("birthYear")} inputMode="numeric" onChange={(e) => setProfile({ ...profile, birthYear: latinDigits(e.target.value) })} />
            <button
              className="px-4 py-2 rounded-lg bg-primary text-white disabled:opacity-40"
              disabled={saveStep.isPending}
              onClick={() =>
                saveStep.mutate({
                  step: "profile",
                  body: { fullName: profile.fullName || data.steps.profile?.fullName, country: profile.country || data.steps.profile?.country, ...(profile.birthYear ? { birthYear: Number(profile.birthYear) } : {}) },
                })
              }
            >
              {t("save")}
            </button>
          </Section>

          <Section saved={t("savedLabel")} title={t("s2")} done={data.steps.idDocument}>
            <p className="text-sm text-primary/70">{t("idHelp")}</p>
            <input aria-label={t("s2")} type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={(e) => e.target.files?.[0] && upload.mutate({ kind: "id", file: e.target.files[0] })} />
          </Section>

          <Section saved={t("savedLabel")} title={t("s3")} done={data.steps.selfie}>
            <input aria-label={t("s3")} type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => e.target.files?.[0] && upload.mutate({ kind: "selfie", file: e.target.files[0] })} />
          </Section>

          <Section saved={t("savedLabel")} title={t("s4")} done={Boolean(data.steps.payout)}>
            <select aria-label={t("s4")} className={inputCls} defaultValue={data.steps.payout?.paymentSystem ?? "bkash"} onChange={(e) => setPayout({ ...payout, paymentSystem: e.target.value })}>
              {PAYOUT_METHODS.map((m) => (
                <option key={m} value={m}>{payoutMethodName(tm, m)}</option>
              ))}
            </select>
            <input className={inputCls} placeholder={t("accountNumber")} defaultValue={data.steps.payout?.accountNumber} onChange={(e) => setPayout({ ...payout, accountNumber: latinDigits(e.target.value) })} />
            <button className="px-4 py-2 rounded-lg bg-primary text-white disabled:opacity-40" disabled={saveStep.isPending} onClick={() => saveStep.mutate({ step: "payout", body: { paymentSystem: payout.paymentSystem, accountNumber: payout.accountNumber || data.steps.payout?.accountNumber } })}>
              {t("save")}
            </button>
          </Section>

          <Section saved={t("savedLabel")} title={t("s5")} done={Boolean(data.steps.skillsNote)}>
            <textarea className={inputCls} rows={4} placeholder={t("skillsPlaceholder")} defaultValue={data.steps.skillsNote ?? ""} onChange={(e) => setSkills(e.target.value)} />
            <button className="px-4 py-2 rounded-lg bg-primary text-white disabled:opacity-40" disabled={saveStep.isPending} onClick={() => saveStep.mutate({ step: "skills", body: { skillsNote: skills || data.steps.skillsNote } })}>
              {t("save")}
            </button>
          </Section>

          <button className="w-full px-4 py-3 rounded-lg bg-secondary text-white font-semibold disabled:opacity-40" disabled={submit.isPending || data.attemptsLeft === 0} onClick={() => submit.mutate()}>
            {t("send")}
          </button>
        </fieldset>
      )}
    </div>
  );
}
