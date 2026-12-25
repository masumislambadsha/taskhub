"use client";

import ScrollArea from "@/components/ui/ScrollArea";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import axios from "axios";
import { MdChevronLeft, MdChevronRight, MdDownload, MdVerified } from "react-icons/md";
import { useLocale, useTranslations } from "next-intl";
import { useApiError } from "@/lib/use-api-error";
import { formatDate, formatNumber } from "@/lib/format";
import type { Locale } from "@/i18n/config";

interface AuditRow {
  _id: string;
  createdAt: string;
  actorId: string;
  actorRole: string;
  action: string;
  targetType: string;
  targetId: string;
  before?: Record<string, unknown>;
  after?: Record<string, unknown>;
  reason?: string;
  ip?: string;
}

interface Verification {
  days: number;
  from: string | null;
  to: string | null;
  changed: Array<{ date: string; sealed: number | null; now: number }>;
  olderThanFirst: number;
}

const EMPTY = { actor: "", action: "", target: "", from: "", to: "" };

export default function AdminAuditPage() {
  const t = useTranslations("adminAudit");
  const errorText = useApiError();
  const locale = useLocale() as Locale;
  const n = (v: number) => formatNumber(v, locale);
  const [page, setPage] = useState(1);
  const [form, setForm] = useState(EMPTY);
  const [filters, setFilters] = useState(EMPTY);

  const params = Object.fromEntries(Object.entries(filters).filter(([, v]) => v));
  const { data, isLoading, error } = useQuery({
    queryKey: ["admin-audit", page, filters],
    queryFn: () =>
      axios.get("/api/v1/admin/audit", { params: { ...params, page } }).then((r) => r.data),
    retry: false,
  });

  const check = useQuery({
    queryKey: ["admin-audit-verify"],
    queryFn: () => axios.get<Verification>("/api/v1/admin/audit/verify").then((r) => r.data),
    enabled: false,
    retry: false,
  });
  const found = check.data;
  const day = (date: string) => formatDate(`${date}T12:00:00+06:00`, locale);
  const intact = found && found.days > 0 && found.changed.length === 0 && found.olderThanFirst === 0;

  const entries: AuditRow[] = data?.entries ?? [];
  const pages: number = data?.pages ?? 1;
  const exportHref = `/api/v1/admin/audit/export?${new URLSearchParams(params).toString()}`;

  const field = (name: keyof typeof EMPTY, label: string, type = "text") => (
    <label className="text-xs text-primary/70 flex flex-col gap-1">
      {label}
      <input
        type={type}
        value={form[name]}
        onChange={(e) => setForm({ ...form, [name]: e.target.value })}
        className="px-3 py-2 rounded-lg border border-primary/20 bg-white text-sm text-primary"
      />
    </label>
  );

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="font-headline text-2xl font-bold text-primary">{t("title")}</h1>
          <p className="text-primary/70 text-sm mt-1">{t("subtitle")}</p>
        </div>
        <div className="flex gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => check.refetch()}
            disabled={check.isFetching}
            className="inline-flex items-center gap-1 px-4 py-2 rounded-lg border border-primary/20 text-sm text-primary hover:border-secondary disabled:opacity-60"
          >
            <MdVerified /> {check.isFetching ? t("verify.busy") : t("verify.button")}
          </button>
          <a
            href={exportHref}
            className="inline-flex items-center gap-1 px-4 py-2 rounded-lg border border-primary/20 text-sm text-primary hover:border-secondary"
          >
            <MdDownload /> {t("export")}
          </a>
        </div>
      </div>

      <div role="status" className="empty:hidden">
        {check.error ? (
          <p className="text-sm text-red-600">{errorText(check.error)}</p>
        ) : !found ? null : found.days === 0 ? (
          <p className="rounded-lg bg-white border border-primary/10 px-4 py-3 text-sm text-primary/70">{t("verify.none")}</p>
        ) : intact ? (
          <p className="rounded-lg bg-green-50 text-green-800 px-4 py-3 text-sm">{t("verify.ok", { days: found.days, from: day(found.from!), to: day(found.to!) })}</p>
        ) : (
          <div className="rounded-lg bg-red-50 text-red-800 px-4 py-3 text-sm space-y-1">
            <p className="font-semibold">{t("verify.bad")}</p>
            <ul className="list-disc pl-5">
              {found.changed.map((c) => (
                <li key={c.date}>
                  {c.sealed === null ? t("verify.lost", { date: day(c.date) }) : t("verify.changed", { date: day(c.date), sealed: n(c.sealed), now: n(c.now) })}
                </li>
              ))}
              {found.olderThanFirst > 0 && <li>{t("verify.older", { count: found.olderThanFirst })}</li>}
            </ul>
          </div>
        )}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          setPage(1);
          setFilters(form);
        }}
        className="flex flex-wrap gap-3 items-end"
      >
        {field("actor", t("fieldActor"))}
        {field("action", t("fieldAction"))}
        {field("target", t("fieldTarget"))}
        {field("from", t("fieldFrom"), "date")}
        {field("to", t("fieldTo"), "date")}
        <button className="px-4 py-2 rounded-lg bg-primary text-white text-sm">{t("filter")}</button>
        <button
          type="button"
          onClick={() => {
            setForm(EMPTY);
            setFilters(EMPTY);
            setPage(1);
          }}
          className="px-4 py-2 rounded-lg border border-primary/20 text-sm text-primary"
        >
          {t("clear")}
        </button>
      </form>

      <ScrollArea label={t("title")} className="bg-white rounded-xl border border-primary/5 shadow-sm">
        {error ? (
          <p className="p-6 text-sm text-red-600">{errorText(error)}</p>
        ) : isLoading ? (
          <p className="p-6 text-sm text-primary/70">{t("loading")}</p>
        ) : entries.length === 0 ? (
          <p className="p-6 text-sm text-primary/70">{t("empty")}</p>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-primary/70 border-b border-primary/5">
                <th className="px-4 py-3">{t("colTime")}</th>
                <th className="px-4 py-3">{t("colActor")}</th>
                <th className="px-4 py-3">{t("colAction")}</th>
                <th className="px-4 py-3">{t("colTarget")}</th>
                <th className="px-4 py-3">{t("colChange")}</th>
              </tr>
            </thead>
            <tbody>
              {entries.map((e) => (
                <tr key={e._id} className="border-b border-primary/5 last:border-0 align-top">
                  <td className="px-4 py-3 whitespace-nowrap">
                    {formatDate(e.createdAt, locale, {
                      dateStyle: undefined,
                      month: "short",
                      day: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                      second: "2-digit",
                      hourCycle: "h23",
                    })}
                  </td>
                  {/* Identifiers and stored values are not in the page's language. */}
                  <td lang="en" className="px-4 py-3" title={e.ip}>
                    <span className="font-mono text-xs">{e.actorId}</span>
                    <div className="text-xs text-primary/70">{e.actorRole}</div>
                  </td>
                  <td lang="en" className="px-4 py-3 font-medium">{e.action}</td>
                  <td lang="en" className="px-4 py-3">
                    <div>{e.targetType}</div>
                    <div className="font-mono text-xs text-primary/70">{e.targetId}</div>
                  </td>
                  <td className="px-4 py-3 text-xs text-primary/70">
                    {e.before && <div>{t.rich("before", { v: () => <code lang="en">{JSON.stringify(e.before)}</code> })}</div>}
                    {e.after && <div>{t.rich("after", { v: () => <code lang="en">{JSON.stringify(e.after)}</code> })}</div>}
                    {e.reason && <div>{t("reason", { value: e.reason })}</div>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </ScrollArea>

      {pages > 1 && (
        <div className="flex items-center gap-3 justify-end text-sm text-primary">
          <button
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page === 1}
            className="p-2 rounded-lg border border-primary/20 disabled:opacity-40"
            aria-label={t("previous")}
          >
            <MdChevronLeft />
          </button>
          <span>{t("pageOf", { page: n(page), pages: n(pages) })}</span>
          <button
            onClick={() => setPage((p) => Math.min(pages, p + 1))}
            disabled={page === pages}
            className="p-2 rounded-lg border border-primary/20 disabled:opacity-40"
            aria-label={t("next")}
          >
            <MdChevronRight />
          </button>
        </div>
      )}
    </div>
  );
}
