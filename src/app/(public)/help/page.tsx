"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import axios from "axios";
import toast from "react-hot-toast";
import { useSession } from "next-auth/react";
import { useTranslations } from "next-intl";
import { useApiError } from "@/lib/use-api-error";
import { applyHelpEvent, parseSse, shouldFallBack, type HelpEventIn, type HelpTurn } from "@/lib/help/stream-client";

/** The help assistant: answers from the help articles with links, or says it does not know. The answer streams in. */
export default function HelpPage() {
  const { status } = useSession();
  const t = useTranslations("help");
  const errorText = useApiError();
  const [question, setQuestion] = useState("");
  const [turns, setTurns] = useState<HelpTurn[]>([]);
  const [busy, setBusy] = useState(false);
  const [ticket, setTicket] = useState("");
  const abortRef = useRef<AbortController | null>(null);
  // Follow the growing answer only while the reader is at the bottom; scrolling up stops it.
  const followRef = useRef(true);

  useEffect(() => {
    const onScroll = () => {
      followRef.current = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 160;
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      abortRef.current?.abort();
    };
  }, []);

  const lastText = turns[turns.length - 1]?.text;
  useEffect(() => {
    // `behavior: "auto"` is an instant jump: no smooth scrolling, so nothing to switch off for reduced motion.
    if (busy && followRef.current) window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "auto" });
  }, [lastText, busy]);

  const patchLast = (fn: (turn: HelpTurn) => HelpTurn) => setTurns((all) => all.map((x, n) => (n === all.length - 1 ? fn(x) : x)));

  async function askPlain(q: string, signal: AbortSignal) {
    const { data } = await axios.post("/api/v1/help/ask", { question: q }, { signal });
    patchLast((x) => ({ ...x, text: data.text, declined: data.declined, citations: data.citations, streaming: false }));
  }

  async function ask() {
    const q = question.trim();
    if (q.length < 3 || busy) return;
    const controller = new AbortController();
    abortRef.current = controller;
    followRef.current = true;
    setBusy(true);
    setQuestion("");
    setTurns((all) => [...all, { question: q, text: "", declined: false, citations: [], streaming: true }]);
    try {
      let res: Response | null = null;
      try {
        res = await fetch("/api/v1/help/stream", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ question: q }),
          signal: controller.signal,
        });
      } catch (err) {
        if (controller.signal.aborted) throw err;
        // The stream could not even start (no fetch streaming, offline proxy): use the plain route.
      }
      if (!res || shouldFallBack(res)) {
        await askPlain(q, controller.signal);
        return;
      }
      if (!res.ok) {
        // Same statuses as the plain route, with its JSON error body.
        const body = await res.json().catch(() => ({}));
        throw { error: body.error, code: body.code, params: body.params, status: res.status };
      }
      let finished = false;
      for await (const ev of parseSse(res.body!)) {
        if (ev.event === "done" || ev.event === "error") finished = true;
        patchLast((x) => applyHelpEvent(x, ev as HelpEventIn));
      }
      // A stream that ends without `done` or `error` was cut: say so instead of leaving a half answer looking complete.
      if (!finished) patchLast((x) => ({ ...x, error: "AI_FAILED", streaming: false }));
    } catch (err) {
      if (controller.signal.aborted) {
        patchLast((x) => ({ ...x, stopped: true, streaming: false }));
      } else {
        const message = errorText(err);
        // Nothing arrived: drop the empty turn and give the question back. Part of an answer arrived: keep it, marked.
        setTurns((all) => (all[all.length - 1]?.text ? all.map((x, n) => (n === all.length - 1 ? { ...x, error: "AI_FAILED", streaming: false } : x)) : all.slice(0, -1)));
        setQuestion((cur) => cur || q);
        toast.error(message);
      }
    } finally {
      abortRef.current = null;
      setBusy(false);
    }
  }

  function stop() {
    abortRef.current?.abort();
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
            {busy ? (
              <button onClick={stop} className="px-5 py-3 rounded-lg border border-primary/40 text-primary">
                {t("stop")}
              </button>
            ) : (
              <button onClick={ask} className="px-5 py-3 rounded-lg bg-primary text-white">
                {t("ask")}
              </button>
            )}
          </div>
          {turns.map((turn, i) => (
            <section key={i} className="rounded-xl border border-primary/10 bg-white p-4 space-y-2">
              <p className="font-semibold">{turn.question}</p>
              {/* One polite live region per answer. While `aria-busy` is true a screen reader waits, then reads the finished answer once, not every word. */}
              <div aria-live="polite" aria-busy={turn.streaming ? "true" : "false"}>
                {turn.streaming && !turn.text ? (
                  <p className="text-primary/70 motion-safe:animate-pulse">{t("thinking")}</p>
                ) : (
                  <p className="text-primary/80 whitespace-pre-wrap">{turn.text}</p>
                )}
                {turn.stopped && <p className="text-sm text-primary/70">{t("stopped")}</p>}
                {turn.error && (
                  <p role="alert" className="text-sm text-red-700">
                    {t("incomplete")} {errorText({ code: turn.error })}
                  </p>
                )}
              </div>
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
              {turn.streaming || turn.stopped || turn.error ? null : !turn.rated ? (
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
