"use client";

import { useState } from "react";
import axios from "axios";
import toast from "react-hot-toast";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiErrorMessage } from "@/lib/api-error";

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

function Section({ title, done, children }: { title: string; done: boolean; children: React.ReactNode }) {
  return (
    <section className="bg-white rounded-xl border border-primary/5 shadow-sm p-5 space-y-3">
      <h2 className="font-headline text-lg font-bold text-primary">
        {title} {done && <span className="text-emerald-600 text-sm font-semibold">saved</span>}
      </h2>
      {children}
    </section>
  );
}

/** The worker's verification: each step saves on its own, then the whole application is sent for review. */
export default function VerificationPage() {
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
      toast.success("Saved");
      refresh();
    },
    onError: (err) => toast.error(apiErrorMessage(err, "Could not save")),
  });
  const upload = useMutation({
    mutationFn: (v: { kind: "id" | "selfie"; file: File }) => {
      const fd = new FormData();
      fd.append("file", v.file);
      return axios.post(`/api/v1/worker/application/document?kind=${v.kind}`, fd);
    },
    onSuccess: () => {
      toast.success("Uploaded");
      refresh();
    },
    onError: (err) => toast.error(apiErrorMessage(err, "Upload failed")),
  });
  const submit = useMutation({
    mutationFn: () => axios.post("/api/v1/worker/application/submit"),
    onSuccess: () => {
      toast.success("Sent for review");
      refresh();
    },
    onError: (err) => toast.error(apiErrorMessage(err, "Could not send")),
  });

  if (!data) return <p className="text-sm text-primary/40">Loading…</p>;
  const editable = data.status === "unverified" || data.status === "rejected";

  return (
    <div className="space-y-6 max-w-2xl">
      <div>
        <h1 className="font-headline text-2xl font-bold text-primary">Verification</h1>
        <p className="text-primary/60 text-sm mt-1">
          We check new workers before they earn. Your documents are stored privately and only an admin reviewing your application can open them.
        </p>
      </div>

      {data.status === "approved" && <p className="rounded-lg bg-emerald-50 text-emerald-800 px-4 py-3 text-sm">You are verified. You can earn.</p>}
      {data.status === "pending" && <p className="rounded-lg bg-amber-50 text-amber-800 px-4 py-3 text-sm">Your application is being reviewed. You will get a notification when it is decided.</p>}
      {data.status === "rejected" && (
        <p className="rounded-lg bg-red-50 text-red-800 px-4 py-3 text-sm">
          Your application was not approved: {data.rejectionReason ?? "no reason given"}. Fix it and apply again ({data.attemptsLeft} attempt{data.attemptsLeft === 1 ? "" : "s"} left).
        </p>
      )}

      {editable && (
        <>
          <Section title="1. About you" done={Boolean(data.steps.profile)}>
            <input className={inputCls} placeholder="Full name, as on your ID" defaultValue={data.steps.profile?.fullName} onChange={(e) => setProfile({ ...profile, fullName: e.target.value })} />
            <input className={inputCls} placeholder="Country" defaultValue={data.steps.profile?.country ?? "Bangladesh"} onChange={(e) => setProfile({ ...profile, country: e.target.value })} />
            <input className={inputCls} placeholder="Birth year (optional)" inputMode="numeric" onChange={(e) => setProfile({ ...profile, birthYear: e.target.value })} />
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
              Save
            </button>
          </Section>

          <Section title="2. ID document" done={data.steps.idDocument}>
            <p className="text-sm text-primary/60">A photo or scan of a government ID (JPG, PNG, WebP or PDF, up to 5 MB).</p>
            <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={(e) => e.target.files?.[0] && upload.mutate({ kind: "id", file: e.target.files[0] })} />
          </Section>

          <Section title="3. Selfie holding the ID (optional)" done={data.steps.selfie}>
            <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => e.target.files?.[0] && upload.mutate({ kind: "selfie", file: e.target.files[0] })} />
          </Section>

          <Section title="4. Payout account" done={Boolean(data.steps.payout)}>
            <select className={inputCls} defaultValue={data.steps.payout?.paymentSystem ?? "bkash"} onChange={(e) => setPayout({ ...payout, paymentSystem: e.target.value })}>
              <option value="bkash">bKash</option>
              <option value="nagad">Nagad</option>
              <option value="bank">Bank</option>
            </select>
            <input className={inputCls} placeholder="Account number" defaultValue={data.steps.payout?.accountNumber} onChange={(e) => setPayout({ ...payout, accountNumber: e.target.value })} />
            <button className="px-4 py-2 rounded-lg bg-primary text-white disabled:opacity-40" disabled={saveStep.isPending} onClick={() => saveStep.mutate({ step: "payout", body: { paymentSystem: payout.paymentSystem, accountNumber: payout.accountNumber || data.steps.payout?.accountNumber } })}>
              Save
            </button>
          </Section>

          <Section title="5. Your skills" done={Boolean(data.steps.skillsNote)}>
            <textarea className={inputCls} rows={4} placeholder="What kind of tasks are you good at?" defaultValue={data.steps.skillsNote ?? ""} onChange={(e) => setSkills(e.target.value)} />
            <button className="px-4 py-2 rounded-lg bg-primary text-white disabled:opacity-40" disabled={saveStep.isPending} onClick={() => saveStep.mutate({ step: "skills", body: { skillsNote: skills || data.steps.skillsNote } })}>
              Save
            </button>
          </Section>

          <button className="w-full px-4 py-3 rounded-lg bg-secondary text-white font-semibold disabled:opacity-40" disabled={submit.isPending || data.attemptsLeft === 0} onClick={() => submit.mutate()}>
            Send for review
          </button>
        </>
      )}
    </div>
  );
}
