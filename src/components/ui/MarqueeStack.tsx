"use client";

import { useReducedMotion } from "framer-motion";
import Marquee from "react-fast-marquee";

/** What TaskHub is built with. `uses` is the package or gateway behind the name; a test checks that it is in use. */
export const STACK = [
  { name: "Next.js", uses: "next" },
  { name: "React", uses: "react" },
  { name: "TypeScript", uses: "typescript" },
  { name: "MongoDB", uses: "mongoose" },
  { name: "Socket.IO", uses: "socket.io" },
  { name: "BullMQ", uses: "bullmq" },
  { name: "Stripe", uses: "stripe" },
  { name: "bKash", uses: "bkash" },
  { name: "SSLCommerz", uses: "sslcommerz" },
  { name: "Tailwind CSS", uses: "tailwindcss" },
  { name: "Playwright", uses: "@playwright/test" },
];

export default function MarqueeStack() {
  const still = useReducedMotion();
  const names = STACK.map((s) => s.name);
  return (
    <>
      {/* The moving row repeats the names; screen readers get them once. Product names, so English in every language. */}
      <p lang="en" className="sr-only">{names.join(", ")}</p>
      <div lang="en" aria-hidden="true">
        <Marquee play={!still} gradient={false} speed={50} pauseOnHover className="grayscale opacity-80">
          {[...names, ...names].map((name, i) => (
            <span key={i} className="font-black text-xl tracking-tighter text-primary mx-10">
              {name}
            </span>
          ))}
        </Marquee>
      </div>
    </>
  );
}
