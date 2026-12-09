"use client";

import { useTranslations } from "next-intl";
import axios from "axios";
import { describeApiError } from "./error-codes";

/** `const errorText = useApiError(); toast.error(errorText(err))` */
export function useApiError() {
  const t = useTranslations("errors");
  return (err: unknown) => {
    if (!axios.isAxiosError(err)) return describeApiError(t, undefined);
    const data = err.response?.data;
    return describeApiError(t, data?.error, err.response?.status, data?.code, data?.params);
  };
}
