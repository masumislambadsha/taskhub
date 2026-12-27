"use client";

import { useEffect, useId, useRef, type KeyboardEvent, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { MdClose } from "react-icons/md";

const FOCUSABLE = "a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled)";

/**
 * A window over the page. Escape, the cross and a click beside it close it. The keyboard stays inside while it is open,
 * and goes back to where it was afterwards.
 */
export default function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const t = useTranslations("common");
  const titleId = useId();
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    box.current?.focus();
    return () => before?.focus();
  }, []);

  function onKeyDown(e: KeyboardEvent) {
    if (e.key === "Escape") onClose();
    if (e.key !== "Tab" || !box.current) return;
    const items = [...box.current.querySelectorAll<HTMLElement>(FOCUSABLE)];
    const last = items.at(-1);
    const [from, to] = e.shiftKey ? [items[0], last] : [last, items[0]];
    if (document.activeElement === from || document.activeElement === box.current) {
      e.preventDefault();
      to?.focus();
    }
  }

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div
        ref={box}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        onKeyDown={onKeyDown}
        onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-4 outline-none"
      >
        <div className="flex justify-between items-start gap-4">
          <h2 id={titleId} className="font-headline text-lg font-bold text-primary">
            {title}
          </h2>
          <button onClick={onClose} aria-label={t("close")} className="p-1 -m-1 text-xl text-primary/70 hover:text-primary">
            <MdClose />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
