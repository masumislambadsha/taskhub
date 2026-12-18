"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import axios from "axios";
import toast from "react-hot-toast";
import { useTranslations } from "next-intl";
import { useApiError } from "@/lib/use-api-error";

/** Shown on every worker and buyer page until the account has confirmed its email address, with a button to send the link again. */
export default function EmailVerificationBanner() {
  const t = useTranslations("emailBanner");
  const errorText = useApiError();
  const queryClient = useQueryClient();
  const [sending, setSending] = useState(false);
  const { data } = useQuery<{ verified: boolean }>({
    queryKey: ["email-verification"],
    queryFn: () => axios.get("/api/v1/auth/email-verification").then((r) => r.data),
    staleTime: 30_000,
    refetchOnWindowFocus: true,
  });
  if (!data || data.verified) return null;

  async function resend() {
    setSending(true);
    try {
      await axios.post("/api/v1/auth/email-verification");
      toast.success(t("sent"));
    } catch (err) {
      if (axios.isAxiosError(err) && err.response?.data?.code === "ALREADY_VERIFIED") {
        await queryClient.invalidateQueries({ queryKey: ["email-verification"] });
      }
      toast.error(errorText(err));
    } finally {
      setSending(false);
    }
  }

  return (
    <div role="status" data-testid="email-verification-banner" className="mb-4 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-sm px-4 py-3 flex items-center justify-between gap-3 flex-wrap">
      <span>{t("text")}</span>
      <button type="button" onClick={resend} disabled={sending} className="font-semibold underline disabled:opacity-60">
        {sending ? t("sending") : t("resend")}
      </button>
    </div>
  );
}
