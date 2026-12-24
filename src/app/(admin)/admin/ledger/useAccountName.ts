import { useTranslations } from "next-intl";

/** Names a ledger account in the reader's language. `name` is the user's name or the task's title, null when it was removed. */
export function useAccountName() {
  const t = useTranslations("adminLedger.accounts");
  return (id: string, name: string | null = null) => {
    if (id.startsWith("escrow:")) return name ? t("task", { title: name }) : t("removedTask");
    if (id.startsWith("user:")) return name ?? t("removedUser");
    return t(id.replace("system:", ""));
  };
}
