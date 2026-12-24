import { createTranslator } from "next-intl";
import en from "../../messages/en.json";
import bn from "../../messages/bn.json";
import type { Locale } from "@/i18n/config";
import { formatNumber } from "@/lib/format";
import type { TrustHint } from "@/lib/trust";

const MESSAGES = { en, bn } as const;

/** The hints of `explainTrust` as sentences in the reader's language (`trustCard.explain.*` in `messages/`). */
export function trustLines(hints: TrustHint[], locale: Locale): string[] {
  const t = createTranslator({ locale, messages: MESSAGES[locale], namespace: "trustCard" });
  const n = (v: number) => formatNumber(v, locale);
  return hints.map((h) => {
    switch (h.key) {
      case "next":
        return t("explain.next", { level: t(`levels.${h.level}`), score: n(h.score), points: n(h.points), next: t(`levels.${h.next}`) });
      case "top":
        return t("explain.top", { level: t(`levels.${h.level}`), score: n(h.score) });
      case "rateLater":
        return t("explain.rateLater", { need: n(h.need), have: n(h.have) });
      case "rate":
        return t("explain.rate", { rate: n(h.rate) });
      case "disputes":
        return t("explain.disputes", { n: n(h.count), points: n(h.points) });
      default:
        return t(`explain.${h.key}`);
    }
  });
}
