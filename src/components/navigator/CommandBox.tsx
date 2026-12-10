"use client";

import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import axios from "axios";
import { useApiError } from "@/lib/use-api-error";
import { describeAction } from "@/lib/navigator/run-plan";
import { modalStore, useOpenModal } from "@/lib/navigator/modal-store";
import { useNavigator } from "@/lib/navigator/use-navigator";
import type { NavAction } from "@/lib/navigator/registry";

type Answer =
  | { status: "plan"; actions: NavAction[]; say: string | null }
  | { status: "suggest"; say: string | null; routes: Array<{ path: string; title: string }> };

interface SpeechRecognitionLike {
  lang: string;
  start(): void;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onend: (() => void) | null;
}

/**
 * Ctrl+K (or ⌘K) opens a box: say where you want to go. The server turns it into validated navigation
 * steps; this runs them, shows "Doing: ..." with a Cancel button, and never submits or changes anything.
 */
export default function CommandBox() {
  const t = useTranslations("navigator");
  const locale = useLocale();
  const errorText = useApiError();
  const pathname = usePathname();
  const { run, cancel } = useNavigator();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [suggest, setSuggest] = useState<Extract<Answer, { status: "suggest" }> | null>(null);
  const [listening, setListening] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const helpOpen = useOpenModal() === "navigator-help";

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((v) => !v);
      } else if (e.key === "Escape") {
        setOpen(false);
        modalStore.close();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  const submit = useCallback(async () => {
    if (text.trim().length < 2 || busy) return;
    setBusy(true);
    setSuggest(null);
    try {
      const { data } = await axios.post<Answer>("/api/v1/navigator", { text, currentRoute: pathname });
      if (data.status === "suggest") {
        setSuggest(data);
        return;
      }
      setOpen(false);
      setText("");
      if (data.say) toast(data.say);
      const id = "navigator-progress";
      const res = await run(data.actions, {
        onStep: (a, i, n) =>
          toast.custom(
            () => (
              <div className="flex items-center gap-3 rounded-lg bg-primary text-white px-4 py-2 text-sm shadow-lg" role="status">
                <span>{t("doing", { step: describeAction(a), index: i + 1, total: n })}</span>
                <button type="button" onClick={() => { cancel(); toast.dismiss(id); }} className="underline font-semibold">{t("cancel")}</button>
              </div>
            ),
            { id, duration: 60_000 },
          ),
      });
      toast.dismiss(id);
      if (res.error) toast.error(t("stopped"));
    } catch (err) {
      toast.error(errorText(err));
    } finally {
      setBusy(false);
    }
  }, [text, busy, pathname, run, cancel, t, errorText]);

  function listen() {
    const w = window as unknown as { SpeechRecognition?: new () => SpeechRecognitionLike; webkitSpeechRecognition?: new () => SpeechRecognitionLike };
    const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!Ctor) return toast(t("noVoice"));
    const rec = new Ctor();
    rec.lang = locale === "bn" ? "bn-BD" : "en-US";
    rec.onresult = (e) => setText(e.results[0][0].transcript);
    rec.onend = () => setListening(false);
    setListening(true);
    rec.start();
  }

  return (
    <>
      {open && (
        <div className="fixed inset-0 z-[100] flex items-start justify-center bg-black/40 px-4 pt-[15vh]" onClick={() => setOpen(false)} role="dialog" aria-modal="true" aria-label={t("title")}>
          <div className="w-full max-w-lg rounded-2xl bg-white p-4 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <form onSubmit={(e) => { e.preventDefault(); void submit(); }} className="flex items-center gap-2">
              <input
                ref={inputRef}
                value={text}
                onChange={(e) => setText(e.target.value)}
                maxLength={300}
                placeholder={t("placeholder")}
                className="flex-1 rounded-lg border border-primary/20 bg-background px-4 py-3 text-primary focus:outline-none focus:ring-2 focus:ring-secondary"
              />
              <button type="button" onClick={listen} aria-label={t("voice")} aria-pressed={listening} className={`rounded-lg border border-primary/20 px-3 py-3 ${listening ? "bg-secondary text-white" : "text-primary"}`}>🎤</button>
              <button type="submit" disabled={busy} className="rounded-lg bg-primary px-4 py-3 text-sm font-semibold text-white disabled:opacity-50">{busy ? "…" : t("go")}</button>
            </form>
            <p className="mt-2 text-xs text-primary/70">{t("hint")}</p>
            {suggest && (
              <div className="mt-3 space-y-2 text-sm text-primary">
                <p>{suggest.say ?? (suggest.routes.length ? t("closest") : t("noMatch"))}</p>
                <ul className="space-y-1">
                  {suggest.routes.map((r) => (
                    <li key={r.path}><Link href={r.path} onClick={() => setOpen(false)} className="font-semibold text-secondary hover:underline">{r.title}</Link></li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
      )}
      {helpOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/40 px-4" onClick={() => modalStore.close()} role="dialog" aria-modal="true" aria-label={t("helpTitle")}>
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <h2 className="font-headline text-lg font-bold text-primary">{t("helpTitle")}</h2>
            <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-primary/80">
              <li>{t("example1")}</li>
              <li>{t("example2")}</li>
              <li>{t("example3")}</li>
            </ul>
            <p className="mt-3 text-xs text-primary/70">{t("safe")}</p>
            <button type="button" onClick={() => modalStore.close()} className="mt-4 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white">{t("close")}</button>
          </div>
        </div>
      )}
    </>
  );
}
