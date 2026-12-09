"use client";

import { useTranslations } from "next-intl";
import { validationText } from "./validation-text";

/** `const v = useValidationText(); <p>{v(errors.email?.message)}</p>` */
export function useValidationText() {
  const t = useTranslations("validation");
  return (message?: string) => validationText(t, message);
}
