"use client";

import { useState, type FormEvent } from "react";
import axios from "axios";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { LEDGER_TX_TYPES } from "@/lib/ledger/types";
import { useApiError } from "@/lib/use-api-error";
import { ledgerHref, type LedgerSearch } from "./search";

const FIELD = "w-full px-3 py-2 rounded-lg border border-primary/20 bg-white text-sm text-primary";
const LABEL = "text-xs text-primary/70 flex flex-col gap-1";
const USER_ID = /^[0-9a-f]{24}$/i;
const ACCOUNT = /^((user|escrow:task):[0-9a-f]{24}|system:[a-z_]+)$/i;

export default function SearchForm({ search }: { search: LedgerSearch }) {
  const t = useTranslations("adminLedger.search");
  const kindName = useTranslations("coinActivity.types");
  const errorText = useApiError();
  const router = useRouter();
  const [form, setForm] = useState({ ...search, account: search.account.replace("user:", "") });
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (field: keyof LedgerSearch) => (e: { target: { value: string } }) => setForm({ ...form, [field]: e.target.value });

  // Some kinds have the same name, because the difference only matters to the code. They are one choice.
  const kinds = new Map<string, string[]>();
  for (const type of LEDGER_TX_TYPES) kinds.set(kindName(type), [...(kinds.get(kindName(type)) ?? []), type]);

  /** The account for what was typed: an email address, a user's ID or an account's ID. */
  async function accountOf(typed: string): Promise<string> {
    if (typed.includes("@")) return `user:${(await axios.post<{ id: string }>("/api/v1/admin/users/lookup", { email: typed })).data.id}`;
    return USER_ID.test(typed) ? `user:${typed}` : typed;
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setProblem("");
    setBusy(true);
    try {
      const account = await accountOf(form.account.trim());
      if (account && !ACCOUNT.test(account)) setProblem(t("invalid"));
      else router.push(ledgerHref({ ...form, account }));
    } catch (err) {
      setProblem(axios.isAxiosError(err) && err.response?.status === 404 ? t("unknown") : errorText(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="bg-white rounded-xl border border-primary/5 shadow-sm p-5 grid gap-4 grid-cols-2 lg:grid-cols-4">
      <label className={`${LABEL} col-span-2`}>
        {t("who")}
        <input
          value={form.account}
          onChange={set("account")}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          aria-invalid={!!problem}
          aria-describedby={problem ? "ledger-search-problem" : undefined}
          className={FIELD}
        />
      </label>
      <label className={`${LABEL} col-span-2`}>
        {t("kind")}
        <select value={form.type} onChange={set("type")} className={FIELD}>
          <option value="">{t("allKinds")}</option>
          {[...kinds].map(([name, types]) => (
            <option key={name} value={types.join()}>
              {name}
            </option>
          ))}
        </select>
      </label>
      <label className={LABEL}>
        {t("from")}
        <input type="date" value={form.from} onChange={set("from")} className={FIELD} />
      </label>
      <label className={LABEL}>
        {t("to")}
        <input type="date" value={form.to} onChange={set("to")} className={FIELD} />
      </label>
      <div className="col-span-2 flex gap-2 items-end">
        <button disabled={busy} className="px-5 py-2 rounded-lg bg-primary text-white text-sm font-semibold disabled:opacity-50">
          {t("submit")}
        </button>
        <button type="button" onClick={() => router.push(ledgerHref({}))} className="px-5 py-2 rounded-lg border border-primary/20 text-sm text-primary">
          {t("clear")}
        </button>
      </div>
      {problem && (
        <p id="ledger-search-problem" role="alert" className="col-span-full text-sm text-red-700">
          {problem}
        </p>
      )}
    </form>
  );
}
