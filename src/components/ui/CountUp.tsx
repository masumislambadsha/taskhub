"use client";

import { useEffect, useRef } from "react";
import { formatNumber } from "@/lib/format";
import type { Locale } from "@/i18n/config";
import {
  useMotionValue,
  useTransform,
  animate,
  m,
  useInView,
} from "framer-motion";

interface CountUpProps {
  value: number;
  prefix?: string;
  suffix?: string;
  decimals?: number;
  className?: string;
  duration?: number;
  /** When given, digits follow this language (Bangla digits for `bn`). */
  locale?: Locale;
}

export default function CountUp({
  value,
  prefix = "",
  suffix = "",
  decimals = 0,
  className,
  duration = 2,
  locale,
}: CountUpProps) {
  const count = useMotionValue(0);
  const rounded = useTransform(
    count,
    (v) =>
      prefix +
      (locale
        ? formatNumber(v, locale, { minimumFractionDigits: decimals, maximumFractionDigits: decimals })
        : v.toFixed(decimals)) +
      suffix,
  );
  const ref = useRef<HTMLSpanElement>(null);
  // No margin: it would shrink the screen on all four sides, and on a phone a number near the left edge would stay at 0.
  const inView = useInView(ref, { once: true });

  useEffect(() => {
    if (!inView) return;
    const controls = animate(count, value, { duration, ease: "easeOut" });
    return controls.stop;
  }, [inView, value, count, duration]);

  return (
    <m.span ref={ref} className={className}>
      {rounded}
    </m.span>
  );
}
