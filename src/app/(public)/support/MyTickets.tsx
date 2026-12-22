"use client";
import { useEffect, useState } from "react";
import axios from "axios";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { formatDateTime } from "@/lib/format";
import type { Locale } from "@/i18n/config";

type Ticket = { id: string; message: string; status: "open" | "closed"; createdAt: string; unread: number; replies: Array<{ message: string; createdAt: string }> };

/** The signed-in user's own support requests with the replies from support. Shows nothing for a visitor who is not signed in. */
export default function MyTickets() {
  const t = useTranslations("support.myTickets");
  const locale = useLocale() as Locale;
  const [tickets, setTickets] = useState<Ticket[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    axios
      .get<{ tickets: Ticket[] }>("/api/v1/help/ticket")
      .then((r) => alive && setTickets(r.data.tickets))
      .catch((err) => {
        if (alive && axios.isAxiosError(err) && err.response?.status !== 401) setFailed(true);
      });
    return () => {
      alive = false;
    };
  }, []);

  if (failed) return <p className="max-w-5xl mx-auto px-4 sm:px-8 mt-14 text-sm text-red-500">{t("loadError")}</p>;
  if (!tickets) return null;

  return (
    <section className="max-w-5xl mx-auto px-4 sm:px-8 mt-14" data-testid="my-tickets">
      <h2 className="font-headline text-2xl font-extrabold text-primary tracking-tighter mb-6">{t("title")}</h2>
      {tickets.length === 0 ? (
        <p className="text-sm text-primary/70">{t("empty")}</p>
      ) : (
        <ul className="space-y-4">
          {tickets.map((k) => (
            <li key={k.id} className="bg-white rounded-2xl border border-primary/5 shadow-sm p-6" data-testid="my-ticket">
              <div className="flex items-center justify-between gap-3 mb-2">
                <span className="text-[10px] font-bold uppercase tracking-widest text-primary/70">{t("you")} · {formatDateTime(k.createdAt, locale)}</span>
                <span className="flex items-center gap-2">
                  {k.unread > 0 && (
                    <span className="rounded-full bg-secondary px-2 py-0.5 text-[10px] font-bold text-white" data-testid="my-ticket-unread">{t("unread", { count: k.unread })}</span>
                  )}
                  <span className={`text-[10px] font-bold uppercase tracking-widest ${k.status === "open" ? "text-secondary" : "text-primary/70"}`}>{t(k.status)}</span>
                </span>
              </div>
              <p className="text-sm text-primary whitespace-pre-wrap break-words">{k.message}</p>
              {k.replies.length === 0 ? (
                <p className="mt-4 text-xs text-primary/70">{t("noReplies")}</p>
              ) : (
                <ul className="mt-4 space-y-3">
                  {k.replies.map((r, i) => (
                    <li key={i} className="border-l-2 border-secondary/40 pl-4" data-testid="my-ticket-reply">
                      <p className="text-[10px] font-bold uppercase tracking-widest text-secondary mb-1">{t("team")} · {formatDateTime(r.createdAt, locale)}</p>
                      <p className="text-sm text-primary whitespace-pre-wrap break-words">{r.message}</p>
                    </li>
                  ))}
                </ul>
              )}
              <Link href={`/support/tickets/${k.id}`} className="mt-4 inline-block text-sm font-semibold text-secondary hover:underline" data-testid="my-ticket-open">
                {t("view")}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
