"use client";

import { m } from "framer-motion";
import { useTranslations } from "next-intl";

const P = "#004030";
const S = "#4A9782";
const A = "#DCD0A8";
const BG = "#FFF9E5";

/** Buyer, task, worker and coin on a ring, with a coin that travels around it. */
function Hub({ size }: { size: number }) {
  const r = size * 0.36;
  const nodeR = size * 0.1;
  const cx = size / 2;
  const cy = size / 2;

  const nodes = [
    { label: "B", color: P, angle: -90 },
    { label: "✓", color: S, angle: 0 },
    { label: "W", color: P, angle: 90 },
    { label: "¢", color: A, angle: 180 },
  ];

  const toRad = (deg: number) => (deg * Math.PI) / 180;

  return (
    <div style={{ width: size, height: size }} className="relative" aria-hidden>
      <svg
        style={{ position: "absolute", inset: 0 }}
        width={size}
        height={size}
      >
        <circle
          cx={cx}
          cy={cy}
          r={r}
          fill="none"
          stroke={`${P}18`}
          strokeWidth={1.5}
          strokeDasharray="4 6"
        />

        <m.circle
          cx={cx}
          cy={cy}
          r={r}
          fill="none"
          stroke={S}
          strokeWidth={2}
          strokeLinecap="round"
          strokeDasharray={`${r * 0.8} ${r * 10}`}
          animate={{ strokeDashoffset: [0, -r * 2 * Math.PI] }}
          transition={{ duration: 3, repeat: Infinity, ease: "linear" }}
          style={{ transformOrigin: `${cx}px ${cy}px` }}
        />
      </svg>

      <m.div
        style={{
          position: "absolute",
          width: nodeR * 0.55,
          height: nodeR * 0.55,
          borderRadius: "50%",
          background: A,
          boxShadow: `0 0 ${nodeR}px ${A}`,
          top: cy - nodeR * 0.275,
          left: cx - nodeR * 0.275,
        }}
        animate={{
          x: Array.from(
            { length: 121 },
            (_, t) => r * Math.cos(toRad((t / 120) * 360 - 90)),
          ),
          y: Array.from(
            { length: 121 },
            (_, t) => r * Math.sin(toRad((t / 120) * 360 - 90)),
          ),
        }}
        transition={{ duration: 3, repeat: Infinity, ease: "linear" }}
      />

      {nodes.map((n, i) => {
        const x = cx + r * Math.cos(toRad(n.angle));
        const y = cy + r * Math.sin(toRad(n.angle));
        return (
          <m.div
            key={i}
            style={{
              position: "absolute",
              width: nodeR * 2,
              height: nodeR * 2,
              borderRadius: "50%",
              background: n.color,
              border: `2px solid ${n.color === A ? "#b8a87a" : S}`,
              top: y - nodeR,
              left: x - nodeR,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: nodeR * 0.85,
              fontWeight: 800,
              color: n.color === P ? BG : P,
              boxShadow: `0 0 ${nodeR * 1.2}px ${n.color}66`,
            }}
            animate={{ scale: [1, 1.18, 1] }}
            transition={{
              duration: 3,
              repeat: Infinity,
              ease: "easeInOut",
              delay: i * 0.75,
            }}
          >
            {n.label}
          </m.div>
        );
      })}

      <m.div
        style={{
          position: "absolute",
          width: nodeR * 1.1,
          height: nodeR * 1.1,
          borderRadius: "50%",
          background: `radial-gradient(circle, ${S}, ${P})`,
          top: cy - nodeR * 0.55,
          left: cx - nodeR * 0.55,
          boxShadow: `0 0 ${nodeR * 1.5}px ${S}88`,
        }}
        animate={{ scale: [1, 1.3, 1], opacity: [0.8, 1, 0.8] }}
        transition={{ duration: 1.5, repeat: Infinity, ease: "easeInOut" }}
      />
    </div>
  );
}

/** The full-page spinner. It reads its own label, so the loading page that shows it waits for nothing. */
export default function Spinner() {
  const t = useTranslations("common");
  return (
    <div className="flex flex-col items-center justify-center gap-3">
      <Hub size={108} />
      <m.p
        className="text-xs font-semibold tracking-[0.2em] uppercase"
        style={{ color: S }}
        animate={{ opacity: [0.4, 1, 0.4] }}
        transition={{ duration: 1.8, repeat: Infinity, ease: "easeInOut" }}
      >
        {t("loading")}
      </m.p>
    </div>
  );
}
