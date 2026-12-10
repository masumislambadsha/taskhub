"use client";

import { useState } from "react";
import Link from "next/link";
import axios from "axios";
import toast from "react-hot-toast";
import { useSession } from "next-auth/react";
import { useTranslations } from "next-intl";
import { useApiError } from "@/lib/use-api-error";

interface Turn {
  question: string;
  text: string;
  declined: boolean;
  citations: Array<{ docSlug: string; docTitle: string; heading: string; href: string }>;
  rated?: boolean;
}

/** The help assistant: answers from the help articles with links, or says it does not know. */
export default function HelpPage() {
  const { status } = useSession();
  const t = useTranslations("help");
  const errorText = useApiError();
  const [question, setQuestion] = useState("");
  const [turns, setTurns] = useState<Turn[]>([]);
  const [busy, setBusy] = useState(false);
  const [ticket, setTicket] = useState("");

  async function ask() {
    const q = question.trim();
    if (q.length < 3) return;
    setBusy(true);
    try {
      const { data } = await axios.post("/api/v1/help/ask", { question: q });
      setTurns((all) => [...all, { question: q, text: data.text, declined: data.declined, citations: data.citations }]);
      setQuestion("");
    } catch (err) {
      toast.error(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  async function rate(i: number, helpful: boolean) {
    const turn = turns[i];
    await axios.post("/api/v1/help/feedback", { question: turn.question, answer: turn.text, helpful }).catch(() => {});
    setTurns((all) => all.map((x, n) => (n === i ? { ...x, rated: true } : x)));
  }

  async function sendTicket() {
    try {
      await axios.post("/api/v1/help/ticket", {
        message: ticket,
        conversation: turns.flatMap((x) => [{ role: "user", text: x.question }, { role: "assistant", text: x.text }]).slice(-20),
      });
      toast.success(t("ticketSent"));
      setTicket("");
    } catch (err) {
      toast.error(errorText(err));
    }
  }

  return (
    <main className="max-w-2xl mx-auto px-4 py-10 space-y-6 text-primary">
      <h1 className="font-headline text-3xl font-bold">{t("title")}</h1>
      <p className="text-sm text-primary/70">
        {t("intro")}
      </p>
      <nav aria-label={t("articlesLabel")} className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
        {["coins", "withdrawals", "submissions", "levels", "verification", "buyers", "safety", "faq"].map((s) => (
          <Link key={s} href={`/help/${s}`} className="underline">
            {t(`topics.${s}`)}
          </Link>
        ))}
      </nav>
      {status !== "authenticated" ? (
        <p className="rounded-lg bg-amber-50 text-amber-900 px-4 py-3 text-sm">
          {t("signIn")}
        </p>
      ) : (
        <>
          <div className="flex gap-2">
            <input
              value={question}
              maxLength={500}
              onChange={(e) => setQuestion(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && !busy && ask()}
              placeholder={t("placeholder")}
              className="flex-1 px-4 py-3 rounded-lg border border-primary/20 bg-background text-primary"
            />
            <button onClick={ask} disabled={busy} className="px-5 py-3 rounded-lg bg-primary text-white disabled:opacity-40">
              {busy ? t("thinking") : t("ask")}
            </button>
          </div>
          {turns.map((turn, i) => (
            <section key={i} className="rounded-xl border border-primary/10 bg-white p-4 space-y-2">
              <p className="font-semibold">{turn.question}</p>
              <p className="text-primary/80 whitespace-pre-wrap">{turn.text}</p>
              {turn.citations.length > 0 && (
                <p className="text-sm">
                  {t("sources")}{" "}
                  {turn.citations.map((c) => (
                    <Link key={c.href} href={c.href} className="underline mr-3">
                      {c.docTitle}: {c.heading}
                    </Link>
                  ))}
                </p>
              )}
              {!turn.rated ? (
                <p className="text-sm text-primary/70">
                  {t("helpful")}{" "}
                  <button className="underline mr-2" onClick={() => rate(i, true)}>
                    {t("yes")}
                  </button>
                  <button className="underline" onClick={() => rate(i, false)}>
                    {t("no")}
                  </button>
                </p>
              ) : (
                <p className="text-sm text-primary/70">{t("thanks")}</p>
              )}
            </section>
          ))}
          <section className="rounded-xl border border-primary/10 p-4 space-y-2">
            <h2 className="font-headline text-lg font-bold">{t("talkTitle")}</h2>
            <textarea value={ticket} onChange={(e) => setTicket(e.target.value)} rows={3} maxLength={2000} placeholder={t("ticketPlaceholder")} className="w-full px-4 py-3 rounded-lg border border-primary/20 bg-background text-primary" />
            <button onClick={sendTicket} disabled={ticket.trim().length < 5} className="px-4 py-2 rounded-lg border border-primary/30 disabled:opacity-40">
              {t("contact")}
            </button>
          </section>
        </>
      )}
    </main>
  );
}
