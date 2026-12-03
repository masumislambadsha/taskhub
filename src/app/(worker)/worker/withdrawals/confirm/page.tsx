"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import axios from "axios";
import { useTranslations } from "next-intl";
import { useApiError } from "@/lib/use-api-error";

/**
 * The page the email link opens. It only confirms when the worker presses the
 * button, so a mail scanner that opens the link cannot confirm for them.
 */
function ConfirmForm() {
  const t = useTranslations("withdrawalConfirm");
  const errorText = useApiError();
  const params = useSearchParams();
  const router = useRouter();
  const id = params.get("id");
  const token = params.get("token");
  const [state, setState] = useState<"idle" | "busy" | "done" | "error">("idle");
  const [message, setMessage] = useState("");

  async function confirm() {
    setState("busy");
    try {
      await axios.post(`/api/v1/withdrawals/${id}/confirm`, { token });
      setState("done");
    } catch (err) {
      setMessage(errorText(err));
      setState("error");
    }
  }

  if (!id || !token) {
    return <p className="text-sm text-primary/60">{t("incomplete")}</p>;
  }
  return (
    <div className="w-full max-w-md bg-white rounded-2xl shadow-xl border border-primary/5 p-8 space-y-4">
      <h1 className="font-headline text-xl font-bold text-primary">{t("title")}</h1>
      {state === "done" ? (
        <>
          <p className="text-sm text-primary/70">{t("done")}</p>
          <button
            className="w-full bg-primary text-white py-3 rounded-lg font-bold"
            onClick={() => router.push("/worker/withdrawals")}
          >
            {t("see")}
          </button>
        </>
      ) : (
        <>
          <p className="text-sm text-primary/70">
            {t("warning")}
          </p>
          {state === "error" && <p className="text-sm text-red-600">{message}</p>}
          <button
            className="w-full bg-primary text-white py-3 rounded-lg font-bold disabled:opacity-60"
            onClick={confirm}
            disabled={state === "busy"}
          >
            {state === "busy" ? t("busy") : t("confirm")}
          </button>
        </>
      )}
    </div>
  );
}

export default function ConfirmWithdrawalPage() {
  return (
    <div className="flex justify-center py-10">
      <Suspense fallback={null}>
        <ConfirmForm />
      </Suspense>
    </div>
  );
}
