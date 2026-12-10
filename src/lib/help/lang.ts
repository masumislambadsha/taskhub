/** The languages the help articles are written in. */
export const HELP_LANGS = ["en", "bn"] as const;
export type HelpLang = (typeof HELP_LANGS)[number];

/** The language of a question: Bangla script means Bangla, anything else English (the same rule the decline text uses). */
export function langOfText(text: string): HelpLang {
  return /[\u0980-\u09FF]/.test(text) ? "bn" : "en";
}

/** The name of the "text before the first heading" chunk in each language. */
export const OVERVIEW_HEADING: Record<HelpLang, string> = { en: "Overview", bn: "সংক্ষেপে" };
