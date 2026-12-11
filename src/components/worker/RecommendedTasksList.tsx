"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import axios from "axios";

export interface RecoRow {
  id: string;
  title: string;
  coins: string;
}

/** The rows of "Recommended for you". Interactive only to log impressions and clicks (no UI depends on it). */
export default function RecommendedTasksList({ list, rows, ids }: { list: "recommended" | "latest"; rows: RecoRow[]; ids: string[] }) {
  const logged = useRef(false);
  useEffect(() => {
    if (!ids.length || logged.current) return;
    logged.current = true;
    axios.post("/api/v1/tasks/reco-events", { list, type: "impression", taskIds: ids }).catch(() => {});
  }, [ids, list]);
  return (
    <ul className="divide-y divide-primary/5">
      {rows.map((r) => (
        <li key={r.id}>
          <Link
            href={`/worker/tasks/${r.id}`}
            onClick={() => void axios.post("/api/v1/tasks/reco-events", { list, type: "click", taskIds: [r.id] }).catch(() => {})}
            className="flex justify-between gap-3 py-2 text-sm text-primary hover:text-secondary"
          >
            <span className="truncate">{r.title}</span>
            <span className="shrink-0 text-primary/70">{r.coins}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
