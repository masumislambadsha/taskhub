"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import axios from "axios";
import { useQuery } from "@tanstack/react-query";

interface Reco {
  source: "profile" | "newest";
  tasks: Array<{ _id: string; title: string; category?: string; payableAmount: number }>;
}

/** "Recommended for you" (or the newest tasks for a worker with no history). Impressions and clicks are logged. */
export default function RecommendedTasks() {
  const { data } = useQuery<Reco>({ queryKey: ["recommended"], queryFn: () => axios.get("/api/v1/tasks/recommended").then((r) => r.data), staleTime: 60_000 });
  const logged = useRef(false);
  const list = data?.source === "profile" ? "recommended" : "latest";
  useEffect(() => {
    if (!data?.tasks.length || logged.current) return;
    logged.current = true;
    axios.post("/api/v1/tasks/reco-events", { list, type: "impression", taskIds: data.tasks.slice(0, 20).map((t) => t._id) }).catch(() => {});
  }, [data, list]);
  if (!data || data.tasks.length === 0) return null;
  return (
    <section className="bg-white rounded-xl border border-primary/5 shadow-sm p-5 space-y-3" aria-label="Recommended for you">
      <h2 className="font-headline text-lg font-bold text-primary">{data.source === "profile" ? "Recommended for you" : "Newest tasks"}</h2>
      <ul className="divide-y divide-primary/5">
        {data.tasks.slice(0, 5).map((t) => (
          <li key={t._id}>
            <Link
              href={`/worker/tasks/${t._id}`}
              onClick={() => void axios.post("/api/v1/tasks/reco-events", { list, type: "click", taskIds: [t._id] }).catch(() => {})}
              className="flex justify-between gap-3 py-2 text-sm text-primary hover:text-secondary"
            >
              <span className="truncate">{t.title}</span>
              <span className="shrink-0 text-primary/60">{t.payableAmount} coins</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
