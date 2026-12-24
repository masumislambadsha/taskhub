"use client";

import { useState, useEffect, useRef } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { useMutation } from "@tanstack/react-query";
import { useSession } from "next-auth/react";
import axios from "axios";
import { useIdempotencyKeys } from "@/lib/use-idempotency-keys";
import { useLocale, useTranslations } from "next-intl";
import { formatNumber } from "@/lib/format";
import type { Locale } from "@/i18n/config";
import { useApiError } from "@/lib/use-api-error";
import toast from "react-hot-toast";
import { COIN_PACKAGES, PAYMENT_GATEWAYS } from "@/lib/constants";
import { CoinPackage } from "@/types";
import { SiStripe } from "react-icons/si";
import { PiCoinFill } from "react-icons/pi";
import BkashIcon from "@/components/icons/BkashIcon";
import RecentCoinActivity from "@/components/ui/RecentCoinActivity";

const GATEWAY_COLORS: Record<string, string> = {
  stripe: "#544CF0",
  bkash: "#E2136E",
  sslcommerz: "#1a3c8f",
};

export default function BuyCoinsPage() {
  const t = useTranslations("buyerCoins");
  const locale = useLocale() as Locale;
  const n = (v: number) => formatNumber(v, locale);
  const errorText = useApiError();
  const idem = useIdempotencyKeys();
  const { data: session, update } = useSession();
  const params = useSearchParams();
  const router = useRouter();
  const [selectedGateway, setSelectedGateway] = useState<string>("stripe");
  const handled = useRef(false);

  useEffect(() => {
    if (handled.current) return;
    const paymentId = params.get("paymentId");
    const success = params.get("success");
    const confirmed = params.get("confirmed");
    if (success && paymentId) {
      handled.current = true;
      if (confirmed) {
        update().then(() => {
          toast.success(t("paid"));
          router.replace("/buyer/coins");
        });
      } else {
        // The server checks the payment with the gateway; the client only
        // asks for the status. A payment still pending is re-checked a few
        // times, since a gateway callback or webhook may land a moment later.
        const check = (attempt: number): Promise<void> =>
          axios
            .post("/api/v1/payments/confirm", { paymentId })
            .then((r) => {
              if (r.data.status === "success") {
                toast.success(t("added", { coins: n(r.data.coins) }));
                update();
                router.replace("/buyer/coins");
              } else if (attempt < 5) {
                return new Promise<void>((resolve) =>
                  setTimeout(resolve, 2000),
                ).then(() => check(attempt + 1));
              } else {
                toast(t("confirming"));
                update();
                router.replace("/buyer/coins");
              }
            })
            .catch(() => {
              toast.error(t("confirmFailed"));
              router.replace("/buyer/coins");
            });
        check(0);
      }
    } else if (params.get("cancelled")) {
      handled.current = true;
      toast.error(t("cancelled"));
      router.replace("/buyer/coins");
    }
  }, []);

  const buyMutation = useMutation({
    mutationFn: ({
      packageId,
      gateway,
    }: {
      packageId: string;
      gateway: string;
    }) =>
      axios
        .post(
          "/api/v1/payments/create-session",
          { packageId, gateway },
          idem.config(`${packageId}:${gateway}`),
        )
        .then((r) => r.data),
    onSuccess: (data, vars) => {
      idem.done(`${vars.packageId}:${vars.gateway}`);
      if (data.url) window.location.href = data.url;
    },
    onError: (err) => toast.error(errorText(err)),
  });

  return (
    <div className="space-y-8 max-w-3xl">
      <div>
        <h1 className="font-headline text-2xl font-bold text-primary">
          {t("title")}
        </h1>
        <p className="text-primary/70 text-sm mt-1">
          {t("balance")}{" "}
          <span className="font-semibold text-secondary">
            {t("coinsValue", { n: n(session?.user?.coins ?? 0) })}
          </span>
        </p>
      </div>

      <div className="bg-white rounded-xl border border-primary/5 shadow-sm p-5">
        <p className="text-sm font-medium text-primary mb-3">{t("method")}</p>
        <div className="flex gap-3 flex-wrap">
          {PAYMENT_GATEWAYS.map((g) => (
            <button
              key={g}
              onClick={() => setSelectedGateway(g)}
              style={
                selectedGateway === g
                  ? {
                      borderColor: GATEWAY_COLORS[g],
                      backgroundColor: `${GATEWAY_COLORS[g]}12`,
                    }
                  : {}
              }
              className={`flex items-center px-4 py-2.5 rounded-lg border-2 transition-all ${
                selectedGateway === g ? "" : "border-primary/10"
              }`}
            >
              <GatewayLogo gateway={g} />
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {COIN_PACKAGES.map((pkg: CoinPackage) => (
          <div
            key={pkg.id}
            className="bg-white rounded-xl border-2 border-primary/5 shadow-sm p-2 sm:p-5 text-center flex flex-col gap-3 transition-all"
          >
            <div className="text-[10.5px] font-bold uppercase tracking-wider text-primary/70">
              {t.has(`packages.${pkg.id}`) ? t(`packages.${pkg.id}`) : pkg.label}
            </div>
            <div className="flex items-center justify-center gap-1">
              <PiCoinFill className="text-amber-500 text-2xl" />
              <span className="text-2xl sm:text-3xl font-bold font-headline text-primary">
                {n(pkg.coins)}
              </span>
            </div>
            <div className="text-xs text-primary/70">{t("coins")}</div>
            <div className="text-xl font-bold text-secondary">${n(pkg.price)}</div>
            <button
              onClick={() =>
                buyMutation.mutate({
                  packageId: pkg.id,
                  gateway: selectedGateway,
                })
              }
              disabled={buyMutation.isPending}
              className="w-full py-2.5 rounded-lg text-xs sm:text-sm font-bold transition-colors disabled:opacity-60 bg-primary text-white hover:bg-primary/90"
            >
              {buyMutation.isPending ? "…" : t("buy")}
            </button>
          </div>
        ))}
      </div>

      <div className="bg-background rounded-xl border border-primary/10 p-4 text-sm text-primary/70">
        <p>
          <strong className="text-primary">{t("noteLabel")}</strong> {t("note")}
        </p>
      </div>

      <RecentCoinActivity role="buyer" />
    </div>
  );
}

function GatewayLogo({ gateway }: { gateway: string }) {
  if (gateway === "stripe") {
    return (
      <span className="flex items-center gap-2 text-[#544CF0]">
        <SiStripe aria-hidden="true" size={22} />
        <span className="font-bold text-sm">Stripe</span>
      </span>
    );
  }
  if (gateway === "bkash") {
    return (
      <span className="flex items-center justify-center bg-[#E2136E] rounded px-3 py-1">
        <BkashIcon height={22} />
      </span>
    );
  }
  
  return (
    <img
      src="/sslcommerz-logo.png"
      alt="SSLCommerz"
      style={{ height: 28, width: "auto" }}
    />
  );
}
