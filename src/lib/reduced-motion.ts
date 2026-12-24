/** The visitor asked their device for less movement; some people get dizzy or sick from it. Browser only. */
export const prefersReducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
