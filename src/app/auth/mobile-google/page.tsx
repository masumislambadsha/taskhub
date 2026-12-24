"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { useSession, signIn } from "next-auth/react";
import { FcGoogle } from "react-icons/fc";
import Logo from "@/components/ui/Logo";
import { useApiError } from "@/lib/use-api-error";

/** The mobile app opens this page in the browser. After the sign-in with Google it goes back to the app through a `taskhub://` link. */
export default function MobileGooglePage() {
  const { data: session, status } = useSession();
  const t = useTranslations("auth");
  const tc = useTranslations("common");
  const errorText = useApiError();
  const [error, setError] = useState<string | null>(null);
  const userId = status === "authenticated" ? session.user?.id : undefined;

  useEffect(() => {
    if (!userId) return;
    fetch("/api/v1/auth/google/mobile-token")
      .then((res) => res.json())
      .then((data) => {
        if (data.token) {
          const userParam = encodeURIComponent(JSON.stringify(data.user));
          window.location.href = `taskhub://callback?token=${data.token}&user=${userParam}`;
        } else {
          setError(errorText(data));
        }
      })
      .catch((err) => setError(errorText(err)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  return (
    <main className="min-h-screen bg-background flex flex-col items-center justify-center gap-6 p-6 text-center">
      <Logo size={40} />
      {error ? (
        <>
          <div role="alert" className="space-y-2">
            <h1 className="font-headline text-xl font-bold text-red-700">{t("mobile.failed")}</h1>
            <p className="text-sm text-primary/70">{error}</p>
          </div>
          <button
            onClick={() => window.location.reload()}
            className="w-full max-w-xs bg-primary text-white py-3 rounded-lg font-semibold hover:bg-primary/90 transition-colors"
          >
            {t("mobile.again")}
          </button>
        </>
      ) : status === "unauthenticated" ? (
        <>
          <h1 className="text-primary/70">{t("mobile.subtitle")}</h1>
          <button
            onClick={() => signIn("google", { callbackUrl: "/auth/mobile-google" })}
            className="w-full max-w-xs flex items-center justify-center gap-3 px-6 py-3 bg-white border border-primary/20 rounded-lg font-semibold text-primary hover:border-secondary transition-colors"
          >
            <FcGoogle className="text-xl" />
            {t("login.google")}
          </button>
        </>
      ) : (
        <p className="text-primary/70">{status === "authenticated" ? t("mobile.redirecting") : tc("loading")}</p>
      )}
    </main>
  );
}
