"use client";

import { useState } from "react";

/** The only interactive part of the referral card: copies the invitation link. */
export default function ReferralCopyButton({ link, copy, copied: copiedLabel }: { link: string; copy: string; copied: string }) {
  const [copied, setCopied] = useState(false);
  async function onCopy() {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // clipboard blocked: the link is shown anyway
    }
  }
  return (
    <button onClick={onCopy} className="px-3 py-1.5 rounded-lg border border-primary/20 text-sm text-primary hover:border-secondary">
      {copied ? copiedLabel : copy}
    </button>
  );
}
