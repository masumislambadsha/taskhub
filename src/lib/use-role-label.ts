"use client";

import { useTranslations } from "next-intl";
import { roleLabel } from "./roles";

/** The name of a role in the chosen language. */
export function useRoleLabel() {
  const t = useTranslations("status");
  return (role: string | null | undefined) => (role && t.has(role) ? t(role) : roleLabel(role));
}
