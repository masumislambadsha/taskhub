"use client";
import { MdCheckCircle, MdError } from "react-icons/md";

import { Suspense, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { useTranslations } from "next-intl";

/** The page the emailed link opens. It sends the token with a POST, so a mail scanner that only loads the page cannot use the link up. */
function VerifyEmail() {
  const t = useTranslations("auth.verify");
  const token = useSearchParams().get("token");
  const [state, setState] = useState<"working" | "ok" | "bad">(token ? "working" : "bad");
  const started = useRef(false);

  useEffect(() => {
    if (!token || started.current) return;
    started.current = true;
    fetch("/api/v1/auth/verify-email", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token }),
    })
      .then((res) => setState(res.ok ? "ok" : "bad"))
      .catch(() => setState("bad"));
  }, [token]);

  if (state === "working") {
    return (
      <p role="status" className="text-primary/70 text-sm">
        {t("working")}
      </p>
    );
  }
  const ok = state === "ok";
  return (
    <div className="text-center space-y-4 max-w-md">
      <div className={`w-16 h-16 rounded-full flex items-center justify-center mx-auto ${ok ? "bg-secondary/10" : "bg-red-50"}`}>
        {ok ? <MdCheckCircle className="text-secondary text-3xl" /> : <MdError className="text-red-500 text-3xl" />}
      </div>
      <h1 className="font-headline text-2xl font-bold text-primary">{ok ? t("successTitle") : t("invalidTitle")}</h1>
      <p className="text-primary/70 text-sm">{ok ? t("successBody") : t("invalidBody")}</p>
      <Link href="/login" className="inline-block mt-2 text-secondary font-semibold text-sm hover:underline">
        {t("signIn")}
      </Link>
    </div>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense>
      <VerifyEmail />
    </Suspense>
  );
}
