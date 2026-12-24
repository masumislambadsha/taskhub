"use client";

import { useTranslations } from "next-intl";
import { useSession } from "next-auth/react";
import { isDemoAdmin } from "@/lib/roles";

/** True for a demo admin. Use it to disable the main action buttons; the server still refuses with 403. */
export function useReadOnly() {
  const { data: session } = useSession();
  const t = useTranslations("common");
  return {
    readOnly: isDemoAdmin(session?.user?.role),
    readOnlyTitle: t("readOnlyDemo"),
    userId: session?.user?.id,
  };
}
