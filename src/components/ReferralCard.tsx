"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import axios from "axios";

interface Data {
  code: string;
  link: string;
  invited: number;
  qualified: number;
  paid: number;
  coinsEarned: number;
  rules: { rewardCoins: number; workerNeeds: string; buyerNeeds: string; holdDays: number };
}

/** The user's invitation link and what it has earned. */
export default function ReferralCard() {
  const { data } = useQuery<Data>({ queryKey: ["referrals"], queryFn: () => axios.get("/api/v1/user/referrals").then((r) => r.data), staleTime: 60_000 });
  const [copied, setCopied] = useState(false);
  if (!data) return null;
  async function copy() {
    try {
      await navigator.clipboard.writeText(data!.link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // clipboard blocked: the link is shown anyway
    }
  }
  return (
    <section className="bg-white rounded-xl border border-primary/5 shadow-sm p-5 space-y-3" aria-label="Invite friends">
      <h2 className="font-headline text-lg font-bold text-primary">Invite friends, earn {data.rules.rewardCoins} coins each</h2>
      <div className="flex gap-2 items-center flex-wrap">
        <code className="text-xs bg-background rounded px-2 py-1 break-all">{data.link}</code>
        <button onClick={copy} className="px-3 py-1.5 rounded-lg border border-primary/20 text-sm text-primary hover:border-secondary">
          {copied ? "Copied" : "Copy link"}
        </button>
      </div>
      <p className="text-xs text-primary/60">
        You both get {data.rules.rewardCoins} coins when your friend has {data.rules.workerNeeds} (a worker) or {data.rules.buyerNeeds} (a buyer), after a {data.rules.holdDays}-day wait. It does not pay if the two accounts look like the same person.
      </p>
      <dl className="grid grid-cols-3 gap-3 text-center text-sm">
        <div>
          <dt className="text-primary/50">Invited</dt>
          <dd className="font-semibold text-primary">{data.invited}</dd>
        </div>
        <div>
          <dt className="text-primary/50">Qualified</dt>
          <dd className="font-semibold text-primary">{data.qualified}</dd>
        </div>
        <div>
          <dt className="text-primary/50">Coins earned</dt>
          <dd className="font-semibold text-primary">{data.coinsEarned}</dd>
        </div>
      </dl>
    </section>
  );
}
