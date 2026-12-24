"use client";

import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import Books from "./Books";
import Movements from "./Movements";
import SearchForm from "./SearchForm";
import { searchFrom } from "./search";

/** The coin ledger: whether the books balance, every movement to search, and the place to correct a user's balance. */
export default function AdminLedgerPage() {
  const t = useTranslations("adminLedger");
  const params = useSearchParams();
  const search = searchFrom(params);
  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-headline text-2xl font-bold text-primary">{t("title")}</h1>
        <p className="text-primary/70 text-sm mt-1">{t("subtitle")}</p>
      </div>
      <div className="grid gap-6 items-start xl:grid-cols-[22rem_1fr]">
        {/* On a phone the balances stand above the movements, unless somebody came for one account. */}
        <div className={search.account ? "max-xl:order-last" : ""}>
          <Books />
        </div>
        <div className="space-y-6 min-w-0">
          <SearchForm key={`form?${params}`} search={search} />
          <Movements key={`list?${params}`} search={search} />
        </div>
      </div>
    </div>
  );
}
