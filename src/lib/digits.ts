const BANGLA = "০১২৩৪৫৬৭৮৯";

/** Bangla digits as 0-9, so that a number typed on a Bangla keyboard counts. The rest of the text stays as it is. */
export const latinDigits = (text: string) => text.replace(/[০-৯]/g, (d) => String(BANGLA.indexOf(d)));
