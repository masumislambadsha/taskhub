import { getTranslations } from "next-intl/server";
import Spinner from "@/components/ui/Spinner";

export default async function Loading() {
  const t = await getTranslations("common");
  return (
    <div className="min-h-screen flex items-center justify-center bg-background text-on-background">
      <Spinner variant="hub" size="xl" label={t("loading")} />
    </div>
  );
}
