"use client";

import { useState, type KeyboardEvent, type PointerEvent } from "react";

/** One day of the history. The texts are written on the server, so they are the same there and here. */
export interface HistoryPoint {
  /** Time of the value, in milliseconds: places the point, so days without one leave a longer line. */
  t: number;
  score: number;
  day: string;
  scoreText: string;
  level: string;
}

export interface HistoryTexts {
  title: string;
  table: string;
  date: string;
  score: string;
  level: string;
}

/** The score over time as one line, with the level limits behind it, a readout under the pointer and a table. */
export default function TrustHistory({ points, limits, texts }: { points: HistoryPoint[]; limits: Array<{ min: number; label: string }>; texts: HistoryTexts }) {
  const [at, setAt] = useState<number | null>(null);
  const first = points[0];
  const last = points[points.length - 1];
  const x = (p: HistoryPoint) => ((p.t - first.t) / (last.t - first.t || 1)) * 100;
  const y = (score: number) => 100 - score;
  const line = points.map((p, i) => `${i ? "L" : "M"}${x(p).toFixed(2)},${y(p.score)}`).join("");
  const shown = at === null ? null : points[at];

  function point(e: PointerEvent<HTMLDivElement>) {
    const box = e.currentTarget.getBoundingClientRect();
    const target = ((e.clientX - box.left) / box.width) * 100;
    setAt(points.reduce((best, p, i) => (Math.abs(x(p) - target) < Math.abs(x(points[best]) - target) ? i : best), 0));
  }
  function step(e: KeyboardEvent) {
    const move = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!move) return;
    e.preventDefault();
    setAt((i) => Math.max(0, Math.min(points.length - 1, (i ?? points.length) + move)));
  }

  return (
    <figure className="space-y-1" data-testid="trust-history">
      <figcaption className="text-sm text-primary/70">{texts.title}</figcaption>
      <div className="flex gap-2">
        <div
          role="img"
          aria-label={`${texts.title}: ${first.day} ${first.scoreText} – ${last.day} ${last.scoreText}`}
          tabIndex={0}
          onPointerMove={point}
          onPointerDown={point}
          onPointerLeave={() => setAt(null)}
          onKeyDown={step}
          onBlur={() => setAt(null)}
          className="relative h-28 flex-1 mt-2 touch-pan-y text-secondary rounded"
        >
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible" aria-hidden="true">
            {[0, ...limits.map((l) => l.min)].map((min) => (
              <line key={min} x1="0" x2="100" y1={y(min)} y2={y(min)} className="stroke-primary/10" vectorEffect="non-scaling-stroke" />
            ))}
            <path d={`${line}L100,100L0,100Z`} fill="currentColor" opacity="0.1" />
            <path d={line} fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
          </svg>
          {shown && <span className="absolute inset-y-0 w-px bg-primary/30" style={{ left: `${x(shown)}%` }} />}
          <span
            className="absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-current ring-2 ring-white dark:ring-[#16201a]"
            style={{ left: `${x(shown ?? last)}%`, top: `${y((shown ?? last).score)}%` }}
          />
          {shown && (
            <span
              role="status"
              className="absolute -top-2 z-10 whitespace-nowrap rounded-lg border border-primary/10 bg-white px-2 py-1 text-xs text-primary shadow-md pointer-events-none"
              style={{ left: `${x(shown)}%`, transform: `translate(-${x(shown)}%, -100%)` }}
            >
              <b>{shown.scoreText}</b> · {shown.level} · {shown.day}
            </span>
          )}
        </div>
        <div className="relative h-28 w-20 mt-2 shrink-0 text-[11px] text-primary/70" aria-hidden="true">
          {limits.map((l) => (
            <span key={l.min} className="absolute left-0 -translate-y-1/2 whitespace-nowrap" style={{ top: `${y(l.min)}%` }}>
              {l.label}
            </span>
          ))}
        </div>
      </div>
      <div className="flex justify-between text-xs text-primary/70 pr-22">
        <span>{first.day}</span>
        <span>{last.day}</span>
      </div>
      <details className="text-xs text-primary/70">
        <summary className="cursor-pointer w-fit">{texts.table}</summary>
        <div className="max-h-48 overflow-y-auto mt-1">
          <table className="w-full text-left">
            <thead>
              <tr>
                <th className="py-1 font-semibold">{texts.date}</th>
                <th className="py-1 font-semibold">{texts.score}</th>
                <th className="py-1 font-semibold">{texts.level}</th>
              </tr>
            </thead>
            <tbody>
              {[...points].reverse().map((p) => (
                <tr key={p.t} className="border-t border-primary/5">
                  <td className="py-1">{p.day}</td>
                  <td className="py-1">{p.scoreText}</td>
                  <td className="py-1">{p.level}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}
