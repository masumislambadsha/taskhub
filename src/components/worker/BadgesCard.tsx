"use client";

import { useQuery } from "@tanstack/react-query";
import axios from "axios";

interface Data {
  badges: Array<{ id: string; name: string; description: string; earned: boolean }>;
  streak: { longest: number };
}
interface Weekly {
  weekKey: string;
  top: Array<{ rank: number; name: string; coins: number }>;
  qualified: number;
  you?: { rank: number; coins: number } | null;
}

/** The worker's badges and longest streak, and this week's top earners with their own rank. */
export default function BadgesCard() {
  const badges = useQuery<Data>({ queryKey: ["badges"], queryFn: () => axios.get("/api/v1/user/badges").then((r) => r.data), staleTime: 60_000 }).data;
  const weekly = useQuery<Weekly>({ queryKey: ["weekly"], queryFn: () => axios.get("/api/v1/leaderboard/weekly").then((r) => r.data), refetchInterval: 60_000 }).data;
  if (!badges && !weekly) return null;
  return (
    <section className="bg-white rounded-xl border border-primary/5 shadow-sm p-5 space-y-5" aria-label="Badges and weekly leaderboard">
      {badges && (
        <div>
          <h2 className="font-headline text-lg font-bold text-primary">
            Badges <span className="text-sm font-normal text-primary/50">longest streak: {badges.streak.longest} day{badges.streak.longest === 1 ? "" : "s"}</span>
          </h2>
          <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-2">
            {badges.badges.map((b) => (
              <li key={b.id} className={`rounded-lg border px-3 py-2 text-sm ${b.earned ? "border-emerald-300 bg-emerald-50 text-emerald-900" : "border-primary/10 text-primary/40"}`}>
                <span className="font-semibold">{b.earned ? "✓ " : ""}{b.name}</span>
                <span className="block text-xs">{b.description}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {weekly && (
        <div>
          <h2 className="font-headline text-lg font-bold text-primary">
            This week&apos;s top earners <span className="text-sm font-normal text-primary/50">{weekly.weekKey}</span>
          </h2>
          {weekly.top.length === 0 ? (
            <p className="text-sm text-primary/50 mt-1">No one has earned this week yet.</p>
          ) : (
            <ol className="mt-2 text-sm divide-y divide-primary/5">
              {weekly.top.map((e) => (
                <li key={e.rank} className="flex justify-between py-1.5 text-primary">
                  <span>
                    {e.rank}. {e.name}
                  </span>
                  <span className="text-primary/60">{e.coins} coins</span>
                </li>
              ))}
            </ol>
          )}
          {weekly.you !== undefined && (
            <p className="text-xs text-primary/60 mt-2">
              {weekly.you ? `Your rank: ${weekly.you.rank} of ${weekly.qualified} (${weekly.you.coins} coins).` : "You are not on the board yet. It lists workers at level Regular or above who earned this week."}
            </p>
          )}
        </div>
      )}
    </section>
  );
}
