"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { browserSupportsWebAuthn, startRegistration } from "@simplewebauthn/browser";
import axios, { isAxiosError } from "axios";
import toast from "react-hot-toast";
import { useLocale, useTranslations } from "next-intl";
import type { Locale } from "@/i18n/config";
import { formatDate } from "@/lib/format";
import { useApiError } from "@/lib/use-api-error";

interface Row {
  _id: string;
  name: string;
  createdAt: string;
  lastUsedAt?: string;
}

/** The admin's own passkeys, on their profile page. Adding and removing ask for a fresh two-factor step. */
export default function Passkeys() {
  const t = useTranslations("adminProfile.passkeys");
  const errorText = useApiError();
  const locale = useLocale() as Locale;
  const qc = useQueryClient();
  const [name, setName] = useState("");
  const list = useQuery({
    queryKey: ["admin-passkeys"],
    queryFn: () => axios.get<{ passkeys: Row[] }>("/api/v1/admin/mfa/passkeys").then((r) => r.data.passkeys),
    retry: false,
  });
  const changed = () => qc.invalidateQueries({ queryKey: ["admin-passkeys"] });
  // The browser's own errors (cancelled, no device) have no code of ours.
  const failed = (err: unknown) => toast.error(isAxiosError(err) ? errorText(err) : t("cancelled"));

  const add = useMutation({
    mutationFn: async () => {
      const { data: optionsJSON } = await axios.post("/api/v1/admin/mfa/passkeys/options");
      const response = await startRegistration({ optionsJSON });
      await axios.post("/api/v1/admin/mfa/passkeys", { name: name.trim(), response });
    },
    onSuccess: () => {
      setName("");
      toast.success(t("added"));
      changed();
    },
    onError: failed,
  });
  const remove = useMutation({ mutationFn: (id: string) => axios.delete(`/api/v1/admin/mfa/passkeys/${id}`), onSuccess: changed, onError: failed });

  // Two-factor switched off, or not set up: nothing to add a passkey to.
  if (list.isError) return null;

  return (
    <section className="bg-white rounded-xl border border-primary/5 shadow-sm p-4 sm:p-6 space-y-4">
      <div>
        <h2 className="font-bold text-primary">{t("title")}</h2>
        <p className="text-xs text-primary/70 mt-1">{t("body")}</p>
      </div>
      {list.data?.length ? (
        <ul className="divide-y divide-primary/5">
          {list.data.map((p) => (
            <li key={p._id} className="flex items-center justify-between gap-3 py-2 text-sm text-primary">
              <span className="min-w-0">
                <span className="font-semibold break-words">{p.name}</span>
                <span className="block text-xs text-primary/70">
                  {p.lastUsedAt ? t("lastUsed", { date: formatDate(p.lastUsedAt, locale) }) : t("addedOn", { date: formatDate(p.createdAt, locale) })}
                </span>
              </span>
              <button type="button" onClick={() => remove.mutate(p._id)} disabled={remove.isPending} className="text-xs font-semibold text-red-700 underline">
                {t("remove")}
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-primary/70">{list.isLoading ? t("loading") : t("none")}</p>
      )}
      {typeof window !== "undefined" && !browserSupportsWebAuthn() ? (
        <p className="text-sm text-primary/70">{t("unsupported")}</p>
      ) : (
        <form
          method="post"
          onSubmit={(e) => {
            e.preventDefault();
            add.mutate();
          }}
          className="flex flex-wrap items-end gap-3"
        >
          <label className="flex flex-col gap-1 text-xs text-primary/70">
            {t("name")}
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              maxLength={60}
              placeholder={t("namePlaceholder")}
              className="px-3 py-2 rounded-lg border border-primary/20 bg-background text-sm text-primary"
            />
          </label>
          <button type="submit" disabled={add.isPending} className="px-5 py-2.5 rounded-lg bg-primary text-white text-sm font-semibold disabled:opacity-60">
            {t("add")}
          </button>
        </form>
      )}
    </section>
  );
}
