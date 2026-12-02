"use client";

import { useState } from "react";
import axios from "axios";
import Swal from "sweetalert2";
import toast from "react-hot-toast";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiErrorMessage } from "@/lib/api-error";
import { useReadOnly } from "@/hooks/useReadOnly";

interface Row {
  _id: string;
  attempts: number;
  waitingHours: number;
  user: { name?: string; email?: string };
}
interface Detail {
  profile: { fullName: string; country: string; birthYear?: number } | null;
  payout: { paymentSystem: string; accountNumber: string } | null;
  skillsNote: string | null;
  idDocumentUrl: string | null;
  selfieUrl: string | null;
  aiSummary: string | null;
  user: { name?: string; email?: string; createdAt?: string };
}

/** Worker applications, longest waiting first. Documents open through short-lived signed links; every view is audited. */
export default function WorkerApplicationsPage() {
  const qc = useQueryClient();
  const { readOnly, readOnlyTitle } = useReadOnly();
  const [open, setOpen] = useState<string | null>(null);
  const list = useQuery({ queryKey: ["worker-applications"], queryFn: () => axios.get("/api/v1/admin/worker-applications").then((r) => r.data) });
  const detail = useQuery<Detail>({
    queryKey: ["worker-application", open],
    enabled: Boolean(open),
    queryFn: () => axios.get(`/api/v1/admin/worker-applications/${open}`).then((r) => r.data),
  });
  const decide = useMutation({
    mutationFn: (v: { id: string; decision: "approved" | "rejected"; reason?: string }) => axios.post(`/api/v1/admin/worker-applications/${v.id}/decide`, v),
    onSuccess: () => {
      toast.success("Decision saved");
      setOpen(null);
      qc.invalidateQueries({ queryKey: ["worker-applications"] });
    },
    onError: (err) => toast.error(apiErrorMessage(err, "Could not save the decision")),
  });

  async function reject(id: string) {
    const { value, isConfirmed } = await Swal.fire({
      title: "Reject this application",
      input: "textarea",
      inputPlaceholder: "Reason shown to the worker (at least 5 characters)",
      showCancelButton: true,
      confirmButtonColor: "#1a4731",
      inputValidator: (v) => (v.trim().length < 5 ? "Write at least 5 characters" : undefined),
    });
    if (isConfirmed && value) decide.mutate({ id, decision: "rejected", reason: value });
  }

  const rows: Row[] = list.data?.applications ?? [];
  const d = detail.data;
  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-headline text-2xl font-bold text-primary">Worker applications</h1>
        <p className="text-primary/60 text-sm mt-1">Longest waiting first. These hold personal documents: opening one is logged.</p>
      </div>
      <div className="bg-white rounded-xl border border-primary/5 shadow-sm overflow-x-auto">
        {rows.length === 0 ? (
          <p className="p-6 text-sm text-primary/40">{list.isLoading ? "Loading…" : "No applications waiting"}</p>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-primary/50 border-b border-primary/5">
                <th className="px-4 py-3">Worker</th>
                <th className="px-4 py-3">Waiting</th>
                <th className="px-4 py-3">Attempt</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r._id} className="border-b border-primary/5 last:border-0">
                  <td className="px-4 py-3">
                    {r.user.name}
                    <span className="block text-xs text-primary/40">{r.user.email}</span>
                  </td>
                  <td className="px-4 py-3">{r.waitingHours}h</td>
                  <td className="px-4 py-3">{r.attempts}</td>
                  <td className="px-4 py-3 text-right">
                    <button onClick={() => setOpen(r._id)} className="px-3 py-1.5 rounded-lg border border-primary/20 text-primary hover:border-secondary">
                      Review
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {open && d && (
        <div className="bg-white rounded-xl border border-primary/5 shadow-sm p-5 space-y-3 text-sm">
          <h2 className="font-headline text-lg font-bold text-primary">{d.user.name}</h2>
          <p>Name on the form: {d.profile?.fullName} ({d.profile?.country}{d.profile?.birthYear ? `, born ${d.profile.birthYear}` : ""})</p>
          <p>Payout: {d.payout?.paymentSystem} {d.payout?.accountNumber}</p>
          <p>Skills: {d.skillsNote}</p>
          {d.aiSummary && <p className="rounded bg-primary/5 p-3">AI summary (a draft, not a decision): {d.aiSummary}</p>}
          <p className="space-x-4">
            {d.idDocumentUrl && <a href={d.idDocumentUrl} target="_blank" rel="noreferrer noopener" className="text-secondary underline">Open ID document</a>}
            {d.selfieUrl && <a href={d.selfieUrl} target="_blank" rel="noreferrer noopener" className="text-secondary underline">Open selfie</a>}
          </p>
          <div className="space-x-2">
            <button disabled={readOnly || decide.isPending} title={readOnlyTitle} onClick={() => decide.mutate({ id: open, decision: "approved" })} className="px-4 py-2 rounded-lg bg-primary text-white disabled:opacity-40">
              Approve
            </button>
            <button disabled={readOnly || decide.isPending} title={readOnlyTitle} onClick={() => reject(open)} className="px-4 py-2 rounded-lg border border-red-300 text-red-700 disabled:opacity-40">
              Reject
            </button>
            <button onClick={() => setOpen(null)} className="px-4 py-2 rounded-lg border border-primary/20 text-primary">
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
