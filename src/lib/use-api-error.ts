"use client";

import { useTranslations } from "next-intl";
import axios from "axios";
import { describeApiError } from "./error-codes";

/** `const errorText = useApiError(); toast.error(errorText(err))` */
export function useApiError() {
  const t = useTranslations("errors");
  return (err: unknown) =>
    describeApiError(t, axios.isAxiosError(err) ? err.response?.data?.error : undefined);
}
