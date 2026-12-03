"use client";

import { useTranslations } from "next-intl";
import axios from "axios";
import { describeApiError } from "./error-codes";

/** `const errorText = useApiError(); toast.error(errorText(err))` */
export function useApiError() {
  const t = useTranslations("errors");
  return (err: unknown) =>
    axios.isAxiosError(err) ? describeApiError(t, err.response?.data?.error, err.response?.status) : describeApiError(t, undefined);
}
