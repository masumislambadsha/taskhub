"use client";

import { useSession } from "next-auth/react";
import { useTranslations } from "next-intl";
import { isSharedDemoEmail } from "@/lib/demo-accounts";
import ApiKeys from "./ApiKeys";
import Deliveries from "./Deliveries";
import Webhooks from "./Webhooks";

export default function DeveloperPage() {
  const t = useTranslations("buyerDeveloper");
  const sharedDemo = isSharedDemoEmail(useSession().data?.user?.email);
  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-headline text-2xl font-bold text-primary">{t("title")}</h1>
        <p className="text-primary/70 text-sm mt-1 max-w-2xl">
          {t("subtitle")}{" "}
          <a href="/api/docs" className="text-secondary underline">
            {t("reference")}
          </a>
        </p>
      </div>
      {sharedDemo && <p className="rounded-lg bg-amber-50 text-amber-800 px-4 py-3 text-sm">{t("demo")}</p>}
      <ApiKeys />
      <Webhooks />
      <Deliveries />
    </div>
  );
}
