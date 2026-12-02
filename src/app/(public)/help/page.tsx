"use client";

import { useState } from "react";
import Link from "next/link";
import axios from "axios";
import toast from "react-hot-toast";
import { useSession } from "next-auth/react";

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
      setTurns((t) => [...t, { question: q, text: data.text, declined: data.declined, citations: data.citations }]);
      setQuestion("");
    } catch (err) {
      toast.error(axios.isAxiosError(err) ? (err.response?.data?.error ?? "Could not get an answer") : "Could not get an answer");
    } finally {
      setBusy(false);
    }
  }

  async function rate(i: number, helpful: boolean) {
    const t = turns[i];
    await axios.post("/api/v1/help/feedback", { question: t.question, answer: t.text, helpful }).catch(() => {});
    setTurns((all) => all.map((x, n) => (n === i ? { ...x, rated: true } : x)));
  }

  async function sendTicket() {
    try {
      await axios.post("/api/v1/help/ticket", {
        message: ticket,
        conversation: turns.flatMap((t) => [{ role: "user", text: t.question }, { role: "assistant", text: t.text }]).slice(-20),
      });
      toast.success("Sent to support. We will email you.");
      setTicket("");
    } catch (err) {
      toast.error(axios.isAxiosError(err) ? (err.response?.data?.error ?? "Could not send") : "Could not send");
    }
  }

  return (
    <main className="max-w-2xl mx-auto px-4 py-10 space-y-6 text-primary">
      <h1 className="font-headline text-3xl font-bold">Help</h1>
      <p className="text-sm text-primary/60">
        Ask a question. Answers come only from our help articles, with links. If the articles do not cover it, the assistant says so.{" "}
        {["coins", "withdrawals", "submissions", "levels", "verification", "buyers", "safety", "faq"].map((s) => (
          <Link key={s} href={`/help/${s}`} className="underline mr-2">
            {s}
          </Link>
        ))}
      </p>
      {status !== "authenticated" ? (
        <p className="rounded-lg bg-amber-50 text-amber-900 px-4 py-3 text-sm">
          Sign in to ask the assistant. You can still read the articles above.
        </p>
      ) : (
        <>
          <div className="flex gap-2">
            <input
              value={question}
              maxLength={500}
              onChange={(e) => setQuestion(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && !busy && ask()}
              placeholder="For example: why is my withdrawal pending?"
              className="flex-1 px-4 py-3 rounded-lg border border-primary/20 bg-background text-primary"
            />
            <button onClick={ask} disabled={busy} className="px-5 py-3 rounded-lg bg-primary text-white disabled:opacity-40">
              {busy ? "Thinking…" : "Ask"}
            </button>
          </div>
          {turns.map((t, i) => (
            <section key={i} className="rounded-xl border border-primary/10 bg-white p-4 space-y-2">
              <p className="font-semibold">{t.question}</p>
              <p className="text-primary/80 whitespace-pre-wrap">{t.text}</p>
              {t.citations.length > 0 && (
                <p className="text-sm">
                  Sources:{" "}
                  {t.citations.map((c) => (
                    <Link key={c.href} href={c.href} className="underline mr-3">
                      {c.docTitle}: {c.heading}
                    </Link>
                  ))}
                </p>
              )}
              {!t.rated ? (
                <p className="text-sm text-primary/60">
                  Was this helpful?{" "}
                  <button className="underline mr-2" onClick={() => rate(i, true)}>
                    Yes
                  </button>
                  <button className="underline" onClick={() => rate(i, false)}>
                    No
                  </button>
                </p>
              ) : (
                <p className="text-sm text-primary/50">Thanks for the feedback.</p>
              )}
            </section>
          ))}
          <section className="rounded-xl border border-primary/10 p-4 space-y-2">
            <h2 className="font-headline text-lg font-bold">Talk to a person</h2>
            <textarea value={ticket} onChange={(e) => setTicket(e.target.value)} rows={3} maxLength={2000} placeholder="Tell support what you need. Your chat above is attached." className="w-full px-4 py-3 rounded-lg border border-primary/20 bg-background text-primary" />
            <button onClick={sendTicket} disabled={ticket.trim().length < 5} className="px-4 py-2 rounded-lg border border-primary/30 disabled:opacity-40">
              Contact support
            </button>
          </section>
        </>
      )}
    </main>
  );
}
