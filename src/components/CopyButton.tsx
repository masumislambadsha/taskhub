"use client";

import { useState } from "react";

const look = "px-3 py-1.5 rounded-lg border border-primary/20 text-sm text-primary hover:border-secondary";

/** Copies a text and says so for two seconds. The text itself must be on the page too: a browser can refuse to copy. */
export default function CopyButton({ text, copy, copied: copiedLabel, className = look }: { text: string; copy: string; copied: string; className?: string }) {
  const [copied, setCopied] = useState(false);
  async function onCopy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // clipboard blocked: the text is shown anyway
    }
  }
  return (
    <button type="button" onClick={onCopy} className={className}>
      {copied ? copiedLabel : copy}
    </button>
  );
}
