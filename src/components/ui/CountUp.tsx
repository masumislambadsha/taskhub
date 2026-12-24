"use client";

import { useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { animate, inView, m, useMotionValue, useTransform } from "framer-motion";
import { useLocale } from "next-intl";
import { formatNumber } from "@/lib/format";
import { prefersReducedMotion } from "@/lib/reduced-motion";
import type { Locale } from "@/i18n/config";

interface CountUpProps {
  value: number;
  prefix?: string;
  suffix?: string;
  decimals?: number;
  className?: string;
  duration?: number;
  /** The language of the digits; the reader's own when not given. */
  locale?: Locale;
}

const noChanges = () => () => {};

function onScreen(el: HTMLElement): boolean {
  const box = el.getBoundingClientRect();
  return box.width > 0 && box.bottom > 0 && box.right > 0 && box.top < window.innerHeight && box.left < window.innerWidth;
}

/**
 * A number that counts up when it comes on the screen. The count is only decoration: the real number is in the page from
 * the start, also in the server's HTML, so a slow phone, a screen reader or a search engine never reads "0 coins". It
 * starts from 0 only at the moment it is going to be seen, and not where the server's HTML has already shown it.
 */
export default function CountUp({ value, prefix = "", suffix = "", decimals = 0, className, duration = 2, locale }: CountUpProps) {
  const reader = useLocale() as Locale;
  const count = useMotionValue(value);
  const text = useTransform(
    count,
    (v) => prefix + formatNumber(v, locale ?? reader, { minimumFractionDigits: decimals, maximumFractionDigits: decimals }) + suffix,
  );
  const ref = useRef<HTMLSpanElement>(null);
  const shown = useRef(false);
  const inBrowser = useSyncExternalStore(noChanges, () => true, () => false);
  const [fromServer] = useState(!inBrowser);

  // Before the browser paints, so a number that counts is not seen at its end first.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (prefersReducedMotion()) {
      count.set(value);
      return;
    }
    let running: { stop: () => void } | undefined;
    const run = () => (running = animate(count, value, { duration, ease: "easeOut" }));
    const start = () => {
      shown.current = true;
      count.set(0);
      run();
    };
    // Already on the screen when the number changes: go on from the old one.
    if (shown.current) {
      run();
      return () => running?.stop();
    }
    count.set(value);
    if (onScreen(el)) {
      if (fromServer) shown.current = true;
      else start();
      return () => running?.stop();
    }
    // Only above and below: a margin at the sides would leave out numbers near the edge of a phone.
    const unwatch = inView(el, start, { margin: "100px 0px 100px 0px" });
    return () => {
      unwatch();
      running?.stop();
    };
  }, [value, duration, count, fromServer]);

  return (
    <m.span ref={ref} className={className}>
      {text}
    </m.span>
  );
}
