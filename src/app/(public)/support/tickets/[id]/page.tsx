"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import axios from "axios";
import { useLocale, useTranslations } from "next-intl";
import { useApiError } from "@/lib/use-api-error";
import { formatDateTime } from "@/lib/format";
import type { Locale } from "@/i18n/config";

type Entry = { from: "user" | "support"; message: string; createdAt: string };
type Ticket = { id: string; message: string; status: "open" | "closed"; createdAt: string; unread: number; canReply: boolean; thread: Entry[] };

/** One support request with the whole thread and a box to answer. Opening it marks the replies as read. */
export default function SupportTicketPage() {
  const { id } = useParams<{ id: string }>();
  const t = useTranslations("support.ticket");
  const locale = useLocale() as Locale;
  const errorText = useApiError();
  const [ticket, setTicket] = useState<Ticket | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "notFound" | "signIn" | "failed">("loading");
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [version, setVersion] = useState(0);

  useEffect(() => {
    let alive = true;
    axios
      .get<{ ticket: Ticket }>(`/api/v1/help/ticket/${id}`)
      .then(async (r) => {
        if (!alive) return;
        setTicket(r.data.ticket);
        setState("ready");
        if (r.data.ticket.unread > 0) await axios.post(`/api/v1/help/ticket/${id}/read`).catch(() => undefined);
      })
      .catch((err) => {
        if (!alive) return;
        const status = axios.isAxiosError(err) ? err.response?.status : undefined;
        setState(status === 404 ? "notFound" : status === 401 ? "signIn" : "failed");
      });
    return () => {
      alive = false;
    };
  }, [id, version]);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    setSending(true);
    setError(null);
    try {
      await axios.post(`/api/v1/help/ticket/${id}/reply`, { message: text });
      setText("");
      setVersion((v) => v + 1);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setSending(false);
    }
  }

  return (
    <main className="max-w-3xl mx-auto px-4 sm:px-8 py-12 sm:py-16">
      <Link href="/support" className="text-sm font-semibold text-secondary hover:underline">{t("back")}</Link>
      {state === "loading" && <p className="mt-8 text-sm text-primary/70">…</p>}
      {state === "notFound" && <p className="mt-8 text-sm text-primary">{t("notFound")}</p>}
      {state === "signIn" && <p className="mt-8 text-sm text-primary">{t("signIn")}</p>}
      {state === "failed" && <p className="mt-8 text-sm text-red-700">{t("loadError")}</p>}
      {state === "ready" && ticket && (
        <section className="mt-6" data-testid="ticket-page">
          <div className="flex items-center justify-between gap-3 mb-4">
            <span className="text-[10px] font-bold uppercase tracking-widest text-primary/70">{t("yourMessage")} · {formatDateTime(ticket.createdAt, locale)}</span>
            <span className={`text-[10px] font-bold uppercase tracking-widest ${ticket.status === "open" ? "text-secondary" : "text-primary/70"}`}>{t(ticket.status)}</span>
          </div>
          <div className="bg-white rounded-2xl border border-primary/5 shadow-sm p-6">
            <p className="text-sm text-primary whitespace-pre-wrap break-words">{ticket.message}</p>
          </div>
          <ul className="mt-6 space-y-3">
            {ticket.thread.map((m, i) => (
              <li
                key={i}
                data-testid={m.from === "user" ? "ticket-follow-up" : "ticket-support-reply"}
                className={m.from === "user" ? "rounded-2xl bg-primary/5 p-4" : "border-l-2 border-secondary/40 pl-4"}
              >
                <p className={`text-[10px] font-bold uppercase tracking-widest mb-1 ${m.from === "user" ? "text-primary/70" : "text-secondary"}`}>
                  {t(m.from === "user" ? "you" : "team")} · {formatDateTime(m.createdAt, locale)}
                </p>
                <p className="text-sm text-primary whitespace-pre-wrap break-words">{m.message}</p>
              </li>
            ))}
          </ul>
          {ticket.canReply ? (
            <form onSubmit={send} className="mt-8 space-y-3">
              <label htmlFor="ticket-follow-up" className="block text-[10px] font-bold uppercase tracking-widest text-primary/70">{t("replyLabel")}</label>
              <textarea
                id="ticket-follow-up"
                value={text}
                onChange={(e) => setText(e.target.value)}
                maxLength={2000}
                rows={4}
                placeholder={t("replyPlaceholder")}
                className="w-full border border-primary/10 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-secondary/30 resize-none"
              />
              {error && <p className="text-red-700 text-xs">{error}</p>}
              <button type="submit" disabled={sending || text.trim().length < 2} className="bg-primary text-white px-6 py-3 rounded-xl font-bold text-sm disabled:opacity-60">
                {sending ? t("sending") : t("send")}
              </button>
            </form>
          ) : (
            <p className="mt-8 text-sm text-primary/70">{ticket.status === "open" ? t("limitNote") : t("closedNote")}</p>
          )}
        </section>
      )}
    </main>
  );
}
