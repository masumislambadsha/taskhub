"use client";

import { Fragment, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import axios from "axios";
import toast from "react-hot-toast";
import { MdChevronLeft, MdChevronRight } from "react-icons/md";
import { useLocale, useTranslations } from "next-intl";
import { useApiError } from "@/lib/use-api-error";
import { formatDateTime, formatNumber } from "@/lib/format";
import type { Locale } from "@/i18n/config";

interface Ticket {
  _id: string;
  userId: string;
  email: string;
  message: string;
  status: "open" | "closed";
  createdAt: string;
  conversation?: Array<{ role: "user" | "assistant"; text: string }>;
  replies?: Array<{ message: string; createdAt: string }>;
  followUps?: Array<{ message: string; createdAt: string }>;
}
interface Feedback {
  _id: string;
  userId: string;
  question: string;
  answer: string;
  helpful: boolean;
  declined: boolean;
  createdAt: string;
}

const select = "px-3 py-2 rounded-lg border border-primary/20 bg-white text-primary text-sm";

export default function AdminSupportPage() {
  const t = useTranslations("adminSupport");
  const locale = useLocale() as Locale;
  const [tab, setTab] = useState<"tickets" | "feedback">("tickets");
  const tabBtn = (id: "tickets" | "feedback", label: string) => (
    <button
      key={id}
      onClick={() => setTab(id)}
      aria-pressed={tab === id}
      className={`px-4 py-2 rounded-lg text-sm border ${tab === id ? "bg-primary text-white border-primary" : "border-primary/20 text-primary"}`}
    >
      {label}
    </button>
  );
  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-headline text-2xl font-bold text-primary">{t("title")}</h1>
        <p className="text-primary/70 text-sm mt-1">{t("subtitle")}</p>
      </div>
      <div className="flex gap-2">
        {tabBtn("tickets", t("tabTickets"))}
        {tabBtn("feedback", t("tabFeedback"))}
      </div>
      {tab === "tickets" ? <Tickets locale={locale} /> : <FeedbackList locale={locale} />}
    </div>
  );
}

function Pager({ page, pages, setPage }: { page: number; pages: number; setPage: (p: number) => void }) {
  const t = useTranslations("adminSupport");
  const locale = useLocale() as Locale;
  if (pages <= 1) return null;
  return (
    <div className="flex items-center gap-3 justify-end text-sm text-primary">
      <button onClick={() => setPage(Math.max(1, page - 1))} disabled={page === 1} className="p-2 rounded-lg border border-primary/20 disabled:opacity-40" aria-label={t("previous")}>
        <MdChevronLeft />
      </button>
      <span>{t("pageOf", { page: formatNumber(page, locale), pages: formatNumber(pages, locale) })}</span>
      <button onClick={() => setPage(Math.min(pages, page + 1))} disabled={page === pages} className="p-2 rounded-lg border border-primary/20 disabled:opacity-40" aria-label={t("next")}>
        <MdChevronRight />
      </button>
    </div>
  );
}

function StatusPill({ status }: { status: "open" | "closed" }) {
  const t = useTranslations("adminSupport");
  const color = status === "open" ? "bg-blue-100 text-blue-800" : "bg-green-100 text-green-800";
  return <span className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold ${color}`}>{t(`status.${status}`)}</span>;
}

/** The user wrote after the last admin reply (or there is a follow-up and no reply yet). */
function userWaiting(r: Pick<Ticket, "replies" | "followUps">) {
  const last = (xs?: Array<{ createdAt: string }>) => (xs && xs.length ? Math.max(...xs.map((x) => new Date(x.createdAt).getTime())) : 0);
  return last(r.followUps) > last(r.replies);
}

function Tickets({ locale }: { locale: Locale }) {
  const t = useTranslations("adminSupport");
  const errorText = useApiError();
  const n = (v: number) => formatNumber(v, locale);
  const qc = useQueryClient();
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [openId, setOpenId] = useState<string | null>(null);
  const [reply, setReply] = useState("");

  const { data, isLoading, error } = useQuery({
    queryKey: ["admin-support-tickets", status, page],
    queryFn: () => axios.get("/api/v1/admin/support/tickets", { params: { status: status || undefined, page } }).then((r) => r.data),
    retry: false,
  });
  const detail = useQuery({
    queryKey: ["admin-support-ticket", openId],
    queryFn: () => axios.get(`/api/v1/admin/support/tickets/${openId}`).then((r) => r.data.ticket as Ticket),
    enabled: !!openId,
    retry: false,
  });
  const setTicket = useMutation({
    mutationFn: (v: { id: string; status: "open" | "closed" }) => axios.patch(`/api/v1/admin/support/tickets/${v.id}`, { status: v.status }),
    onSuccess: () => {
      toast.success(t("updated"));
      qc.invalidateQueries({ queryKey: ["admin-support-tickets"] });
      qc.invalidateQueries({ queryKey: ["admin-support-ticket"] });
    },
    onError: (err) => toast.error(errorText(err)),
  });

  const sendReply = useMutation({
    mutationFn: (v: { id: string; message: string }) => axios.post(`/api/v1/admin/support/tickets/${v.id}/reply`, { message: v.message }),
    onSuccess: () => {
      toast.success(t("replySent"));
      setReply("");
      qc.invalidateQueries({ queryKey: ["admin-support-ticket"] });
    },
    onError: (err) => toast.error(errorText(err)),
  });

  const tickets: Ticket[] = data?.tickets ?? [];
  const counts = data?.counts ?? { open: 0, closed: 0 };
  const ticket = detail.data;

  return (
    <div className="space-y-4">
      <div className="flex gap-3 flex-wrap items-center text-sm">
        <select
          aria-label={t("colStatus")}
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
          }}
          className={select}
        >
          <option value="">{t("allStatuses")}</option>
          <option value="open">{t("status.open")}</option>
          <option value="closed">{t("status.closed")}</option>
        </select>
        <span className="text-primary/70">{t("ticketCounts", { open: n(counts.open), closed: n(counts.closed) })}</span>
      </div>

      <div className="bg-white rounded-xl border border-primary/5 shadow-sm overflow-x-auto">
        {error ? (
          <p className="p-6 text-sm text-red-600">{errorText(error)}</p>
        ) : isLoading ? (
          <p className="p-6 text-sm text-primary/70">{t("loading")}</p>
        ) : tickets.length === 0 ? (
          <p className="p-6 text-sm text-primary/70">{t("emptyTickets")}</p>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-primary/70 border-b border-primary/5">
                <th className="px-4 py-3">{t("colTime")}</th>
                <th className="px-4 py-3">{t("colEmail")}</th>
                <th className="px-4 py-3">{t("colMessage")}</th>
                <th className="px-4 py-3">{t("colStatus")}</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody>
              {tickets.map((r) => (
                <tr key={r._id} className="border-b border-primary/5 last:border-0 align-top">
                  <td className="px-4 py-3 whitespace-nowrap">{formatDateTime(r.createdAt, locale)}</td>
                  <td className="px-4 py-3">{r.email}</td>
                  <td className="px-4 py-3 max-w-sm">
                    <div className="truncate" title={r.message}>{r.message}</div>
                  </td>
                  <td className="px-4 py-3">
                    <StatusPill status={r.status} />
                    {r.status === "open" && userWaiting(r) && (
                      <span className="ml-2 inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-800" data-testid="admin-ticket-user-replied">{t("userReplied")}</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    <button onClick={() => setOpenId(openId === r._id ? null : r._id)} className="px-3 py-1.5 rounded-lg border border-primary/20 text-primary hover:border-secondary">
                      {openId === r._id ? t("hide") : t("view")}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {openId && (
        <section className="bg-white rounded-xl border border-primary/5 shadow-sm p-5 space-y-4" aria-label={t("detailTitle")}>
          {detail.isLoading ? (
            <p className="text-sm text-primary/70">{t("loading")}</p>
          ) : detail.error ? (
            <p className="text-sm text-red-600">{errorText(detail.error)}</p>
          ) : ticket ? (
            <>
              <div className="flex items-start justify-between gap-4 flex-wrap">
                <div>
                  <h2 className="font-headline text-lg font-bold text-primary">{t("detailTitle")}</h2>
                  <p className="text-xs text-primary/70">
                    {ticket.email} · {formatDateTime(ticket.createdAt, locale)} · <span className="font-mono">{ticket.userId}</span>
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <StatusPill status={ticket.status} />
                  <button
                    onClick={() => setTicket.mutate({ id: ticket._id, status: ticket.status === "open" ? "closed" : "open" })}
                    disabled={setTicket.isPending}
                    className="px-4 py-2 rounded-lg bg-primary text-white text-sm disabled:opacity-50"
                  >
                    {ticket.status === "open" ? t("markResolved") : t("reopen")}
                  </button>
                </div>
              </div>
              <p className="text-sm text-primary whitespace-pre-wrap">{ticket.message}</p>
              {(ticket.replies ?? []).length > 0 && (
                <div>
                  <h3 className="text-sm font-semibold text-primary mb-2">{t("earlierReplies")}</h3>
                  <ul className="space-y-2">
                    {ticket.replies!.map((r, i) => (
                      <li key={i} className="text-sm rounded-lg p-3 bg-secondary/10">
                        <div className="text-xs text-primary/70 mb-1">{formatDateTime(r.createdAt, locale)}</div>
                        <div className="whitespace-pre-wrap">{r.message}</div>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {(ticket.followUps ?? []).length > 0 && (
                <div>
                  <h3 className="text-sm font-semibold text-primary mb-2">{t("userFollowUps")}</h3>
                  <ul className="space-y-2">
                    {ticket.followUps!.map((r, i) => (
                      <li key={i} className="text-sm rounded-lg p-3 bg-primary/5" data-testid="admin-ticket-followup">
                        <div className="text-xs text-primary/70 mb-1">{formatDateTime(r.createdAt, locale)}</div>
                        <div className="whitespace-pre-wrap">{r.message}</div>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {ticket.status === "open" && (
                <form
                  className="space-y-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    sendReply.mutate({ id: ticket._id, message: reply });
                  }}
                >
                  <label htmlFor="ticket-reply" className="text-sm font-semibold text-primary">{t("replyLabel")}</label>
                  <textarea
                    id="ticket-reply"
                    value={reply}
                    onChange={(e) => setReply(e.target.value)}
                    maxLength={2000}
                    rows={3}
                    placeholder={t("replyPlaceholder")}
                    className="w-full px-3 py-2 rounded-lg border border-primary/20 text-sm text-primary"
                  />
                  <button type="submit" disabled={sendReply.isPending || reply.trim().length < 2} className="px-4 py-2 rounded-lg bg-primary text-white text-sm disabled:opacity-50">
                    {t("sendReply")}
                  </button>
                </form>
              )}
              <div>
                <h3 className="text-sm font-semibold text-primary mb-2">{t("conversation")}</h3>
                {(ticket.conversation ?? []).length === 0 ? (
                  <p className="text-sm text-primary/70">{t("noConversation")}</p>
                ) : (
                  <ul className="space-y-2">
                    {ticket.conversation!.map((m, i) => (
                      <li key={i} className={`text-sm rounded-lg p-3 ${m.role === "user" ? "bg-primary/5" : "bg-secondary/10"}`}>
                        <div className="text-xs text-primary/70 mb-1">{t(`role.${m.role}`)}</div>
                        <div className="whitespace-pre-wrap">{m.text}</div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </>
          ) : null}
        </section>
      )}

      <Pager page={page} pages={data?.pages ?? 1} setPage={setPage} />
    </div>
  );
}

function FeedbackList({ locale }: { locale: Locale }) {
  const t = useTranslations("adminSupport");
  const errorText = useApiError();
  const n = (v: number) => formatNumber(v, locale);
  const [helpful, setHelpful] = useState("");
  const [answered, setAnswered] = useState("");
  const [page, setPage] = useState(1);
  const [openId, setOpenId] = useState<string | null>(null);

  const { data, isLoading, error } = useQuery({
    queryKey: ["admin-support-feedback", helpful, answered, page],
    queryFn: () =>
      axios.get("/api/v1/admin/support/feedback", { params: { helpful: helpful || undefined, answered: answered || undefined, page } }).then((r) => r.data),
    retry: false,
  });
  const rows: Feedback[] = data?.feedback ?? [];
  const counts = data?.counts ?? { helpful: 0, notHelpful: 0 };

  return (
    <div className="space-y-4">
      <div className="flex gap-3 flex-wrap items-center text-sm">
        <select
          aria-label={t("colHelpful")}
          value={helpful}
          onChange={(e) => {
            setHelpful(e.target.value);
            setPage(1);
          }}
          className={select}
        >
          <option value="">{t("anyHelpful")}</option>
          <option value="yes">{t("helpfulYes")}</option>
          <option value="no">{t("helpfulNo")}</option>
        </select>
        <select
          aria-label={t("colBot")}
          value={answered}
          onChange={(e) => {
            setAnswered(e.target.value);
            setPage(1);
          }}
          className={select}
        >
          <option value="">{t("anyAnswered")}</option>
          <option value="answered">{t("botAnswered")}</option>
          <option value="declined">{t("botDeclined")}</option>
        </select>
        <span className="text-primary/70">{t("feedbackCounts", { up: n(counts.helpful), down: n(counts.notHelpful) })}</span>
      </div>

      <div className="bg-white rounded-xl border border-primary/5 shadow-sm overflow-x-auto">
        {error ? (
          <p className="p-6 text-sm text-red-600">{errorText(error)}</p>
        ) : isLoading ? (
          <p className="p-6 text-sm text-primary/70">{t("loading")}</p>
        ) : rows.length === 0 ? (
          <p className="p-6 text-sm text-primary/70">{t("emptyFeedback")}</p>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-primary/70 border-b border-primary/5">
                <th className="px-4 py-3">{t("colTime")}</th>
                <th className="px-4 py-3">{t("colQuestion")}</th>
                <th className="px-4 py-3">{t("colHelpful")}</th>
                <th className="px-4 py-3">{t("colBot")}</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <Fragment key={r._id}>
                  <tr className="border-b border-primary/5 align-top">
                    <td className="px-4 py-3 whitespace-nowrap">{formatDateTime(r.createdAt, locale)}</td>
                    <td className="px-4 py-3 max-w-sm"><div className="truncate" title={r.question}>{r.question}</div></td>
                    <td className="px-4 py-3">{r.helpful ? t("helpfulYes") : t("helpfulNo")}</td>
                    <td className="px-4 py-3">{r.declined ? t("botDeclined") : t("botAnswered")}</td>
                    <td className="px-4 py-3 text-right">
                      <button onClick={() => setOpenId(openId === r._id ? null : r._id)} className="px-3 py-1.5 rounded-lg border border-primary/20 text-primary hover:border-secondary">
                        {openId === r._id ? t("hide") : t("view")}
                      </button>
                    </td>
                  </tr>
                  {openId === r._id && (
                    <tr className="border-b border-primary/5 bg-primary/[0.02]">
                      <td colSpan={5} className="px-4 py-3 space-y-2 text-sm">
                        <div><span className="text-xs text-primary/70">{t("colQuestion")}</span><div className="whitespace-pre-wrap">{r.question}</div></div>
                        <div><span className="text-xs text-primary/70">{t("colAnswer")}</span><div className="whitespace-pre-wrap">{r.answer}</div></div>
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
            </tbody>
          </table>
        )}
      </div>
      <Pager page={page} pages={data?.pages ?? 1} setPage={setPage} />
    </div>
  );
}
