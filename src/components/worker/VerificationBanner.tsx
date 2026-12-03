"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import axios from "axios";
import { useTranslations } from "next-intl";

/** Shown to workers who are not approved yet, on every worker page. Hidden once approved. */
export default function VerificationBanner() {
  const t = useTranslations("verifyBanner");
  const { data } = useQuery<{ status: string }>({
    queryKey: ["worker-application"],
    queryFn: () => axios.get("/api/v1/worker/application").then((r) => r.data),
    staleTime: 60_000,
  });
  if (!data || data.status === "approved") return null;
  const text =
    data.status === "pending" ? t("pending") : data.status === "rejected" ? t("rejected") : t("unverified");
  return (
    <div role="status" className="mb-4 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-sm px-4 py-3 flex items-center justify-between gap-3 flex-wrap">
      <span>{text}</span>
      <Link href="/worker/verification" className="font-semibold underline">
        {t("link")}
      </Link>
    </div>
  );
}
