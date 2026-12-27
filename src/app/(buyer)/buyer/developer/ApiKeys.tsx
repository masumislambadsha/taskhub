"use client";

import { useRef, useState, type SubmitEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import axios from "axios";
import { useLocale, useTranslations } from "next-intl";
import toast from "react-hot-toast";
import Swal from "sweetalert2";
import type { Locale } from "@/i18n/config";
import { API_SCOPES, type ApiScope } from "@/lib/developer-options";
import { formatDate, formatDateTime, formatNumber } from "@/lib/format";
import { useApiError } from "@/lib/use-api-error";
import { curlCommand, mcpCommand } from "./data";
import { Card, Choices, Code, OneTime, dangerLook, inputLook, labelLook, primaryLook } from "./parts";

interface Key {
  _id: string;
  name: string;
  prefix: string;
  scopes: ApiScope[];
  createdAt: string;
  lastUsedAt?: string;
  revokedAt?: string;
}

const KEYS = ["api-keys"];

export default function ApiKeys() {
  const t = useTranslations("buyerDeveloper");
  const tc = useTranslations("common");
  const locale = useLocale() as Locale;
  const errorText = useApiError();
  const qc = useQueryClient();
  const form = useRef<HTMLFormElement>(null);
  const [made, setMade] = useState<{ key: string; scopes: ApiScope[] } | null>(null);
  const { data, isPending, error } = useQuery<{ keys: Key[] }>({ queryKey: KEYS, queryFn: () => axios.get("/api/v1/api-keys").then((r) => r.data) });

  const create = useMutation({
    mutationFn: (v: { name: string; scopes: string[] }) => axios.post("/api/v1/api-keys", v).then((r) => r.data),
    onSuccess: (key) => {
      setMade(key);
      form.current?.reset();
      qc.invalidateQueries({ queryKey: KEYS });
    },
    onError: (err) => toast.error(errorText(err)),
  });
  const revoke = useMutation({
    mutationFn: (id: string) => axios.delete(`/api/v1/api-keys/${id}`),
    onSuccess: () => toast.success(t("keys.revoked")),
    onError: (err) => toast.error(errorText(err)),
    onSettled: () => qc.invalidateQueries({ queryKey: KEYS }),
  });

  function onSubmit(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    const values = new FormData(e.currentTarget);
    create.mutate({ name: String(values.get("name")), scopes: values.getAll("scopes").map(String) });
  }

  async function askRevoke(key: Key) {
    const { isConfirmed } = await Swal.fire({
      title: t("keys.revokeTitle"),
      text: t("keys.revokeBody", { name: key.name }),
      icon: "warning",
      showCancelButton: true,
      confirmButtonText: t("keys.revoke"),
      cancelButtonText: tc("cancel"),
      confirmButtonColor: "#b91c1c",
    });
    if (isConfirmed) revoke.mutate(key._id);
  }

  const keys = data?.keys ?? [];
  const active = keys.filter((k) => !k.revokedAt);
  const revoked = keys.filter((k) => k.revokedAt);
  const readable = made?.scopes.includes("tasks:read") ? "tasks" : made?.scopes.includes("submissions:read") ? "submissions" : null;

  return (
    <Card title={t("keys.title")} body={t("keys.body")}>
      {made && (
        <OneTime key={made.key} title={t("keys.madeTitle")} body={t("keys.madeBody")} value={made.key} onDone={() => setMade(null)}>
          {readable && (
            <div className="space-y-2">
              <p className="text-sm text-primary">{t(`keys.try.${readable}`)}</p>
              <Code>{curlCommand(made.key, readable)}</Code>
            </div>
          )}
          <div className="space-y-2">
            <p className="text-sm text-primary">{t("keys.mcp")}</p>
            <Code>{mcpCommand(made.key)}</Code>
          </div>
        </OneTime>
      )}

      {isPending ? (
        <p className="text-sm text-primary/70">{tc("loading")}</p>
      ) : error ? (
        <p className="text-sm text-red-700">{errorText(error)}</p>
      ) : active.length === 0 ? (
        <p className="text-sm text-primary/70">{t("keys.none")}</p>
      ) : (
        <ul className="divide-y divide-primary/5">
          {active.map((k) => (
            <li key={k._id} className="py-3 flex flex-wrap items-start justify-between gap-3 text-sm">
              <div className="min-w-0 space-y-1">
                <p className="font-semibold text-primary break-words">
                  {k.name} <code lang="en" className="ml-1 text-xs font-normal text-primary/70">{k.prefix}…</code>
                </p>
                <p className="text-primary/70">{k.scopes.map((s) => t(`scopes.${s}`)).join(" · ")}</p>
                <p className="text-xs text-primary/70">
                  {t("keys.made", { when: formatDate(k.createdAt, locale) })} · {k.lastUsedAt ? t("keys.used", { when: formatDateTime(k.lastUsedAt, locale) }) : t("keys.unused")}
                </p>
              </div>
              <button type="button" onClick={() => askRevoke(k)} disabled={revoke.isPending} aria-label={t("keys.revokeNamed", { name: k.name })} className={dangerLook}>
                {t("keys.revoke")}
              </button>
            </li>
          ))}
        </ul>
      )}
      {revoked.length > 0 && (
        <details className="text-sm text-primary/70">
          <summary className="cursor-pointer">{t("keys.old", { count: formatNumber(revoked.length, locale) })}</summary>
          <ul className="mt-2 space-y-1">
            {revoked.map((k) => (
              <li key={k._id} className="break-words">
                {k.name} <code lang="en" className="text-xs">{k.prefix}…</code> · {t("keys.revokedAt", { when: formatDateTime(k.revokedAt!, locale) })}
              </li>
            ))}
          </ul>
        </details>
      )}

      <form ref={form} method="post" onSubmit={onSubmit} className="space-y-4 border-t border-primary/5 pt-5">
        <div>
          <label htmlFor="api-key-name" className={labelLook}>{t("keys.name")}</label>
          <input id="api-key-name" name="name" required maxLength={60} autoComplete="off" placeholder={t("keys.nameExample")} className={`${inputLook} sm:max-w-md`} />
        </div>
        <Choices legend={t("keys.may")} name="scopes" options={API_SCOPES.map((s) => ({ value: s, text: t(`scopes.${s}`) }))} checked={(s) => s.endsWith(":read")} />
        <button type="submit" disabled={create.isPending} className={primaryLook}>
          {create.isPending ? tc("loading") : t("keys.create")}
        </button>
      </form>
    </Card>
  );
}
