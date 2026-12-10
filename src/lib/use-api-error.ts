"use client";

import { useTranslations } from "next-intl";
import axios from "axios";
import { describeApiError } from "./error-codes";

/** `const errorText = useApiError(); toast.error(errorText(err))` */
export function useApiError() {
  const t = useTranslations("errors");
  return (err: unknown) => {
    // A plain `{ code, error?, status?, params? }` (a streamed `error` event or a non-2xx fetch answer) reads like an axios error body.
    if (!axios.isAxiosError(err)) {
      if (typeof err === "object" && err !== null && ("code" in err || "error" in err)) {
        const e = err as { code?: unknown; error?: unknown; status?: number; params?: Record<string, string | number> };
        return describeApiError(t, e.error, e.status, e.code, e.params);
      }
      return describeApiError(t, undefined);
    }
    const data = err.response?.data;
    return describeApiError(t, data?.error, err.response?.status, data?.code, data?.params);
  };
}
