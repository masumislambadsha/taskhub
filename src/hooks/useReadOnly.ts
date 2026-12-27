"use client";

import { useTranslations } from "next-intl";
import { useSession } from "next-auth/react";
import { isDemoAdmin } from "@/lib/roles";

/** True for a demo admin. Use it to disable the main action buttons; the server still refuses with 403. */
export function useReadOnly() {
  const { data: session } = useSession();
  const t = useTranslations("common");
  const readOnly = isDemoAdmin(session?.user?.role);
  return {
    readOnly,
    /** For the `title` of a disabled button; undefined for everybody else. */
    readOnlyTitle: readOnly ? t("readOnlyDemo") : undefined,
    userId: session?.user?.id,
  };
}
