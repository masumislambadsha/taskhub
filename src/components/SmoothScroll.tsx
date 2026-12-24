"use client";

import { useEffect } from "react";
import { prefersReducedMotion } from "@/lib/reduced-motion";

/**
 * Smooth scrolling (Lenis driven by the GSAP ticker). The three libraries are about 150 KB of script that
 * nothing needs for the first paint, so they are loaded with a dynamic import once the browser is idle,
 * not in the entry bundle of every page.
 */
export default function SmoothScroll({
  children,
}: {
  children: React.ReactNode;
}) {
  useEffect(() => {
    if (prefersReducedMotion()) return;
    let cancelled = false;
    let stop: (() => void) | undefined;

    const start = async () => {
      const [{ default: Lenis }, { gsap }, { ScrollTrigger }] = await Promise.all([
        import("lenis"),
        import("gsap"),
        import("gsap/ScrollTrigger"),
      ]);
      if (cancelled) return;
      gsap.registerPlugin(ScrollTrigger);
      const lenis = new Lenis({
        duration: 1.2,
        easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
        smoothWheel: true,
      });
      const tick = (time: number) => lenis.raf(time * 1000);
      lenis.on("scroll", ScrollTrigger.update);
      gsap.ticker.add(tick);
      gsap.ticker.lagSmoothing(0);
      stop = () => {
        lenis.destroy();
        gsap.ticker.remove(tick);
      };
    };

    const w = window as Window & { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number; cancelIdleCallback?: (id: number) => void };
    const idle = typeof w.requestIdleCallback === "function";
    const handle = idle ? w.requestIdleCallback!(() => void start(), { timeout: 2000 }) : window.setTimeout(() => void start(), 200);

    return () => {
      cancelled = true;
      if (idle) w.cancelIdleCallback?.(handle);
      else window.clearTimeout(handle);
      stop?.();
    };
  }, []);

  return <>{children}</>;
}
