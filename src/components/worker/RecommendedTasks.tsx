import { headers } from "next/headers";
import { getLocale, getTranslations } from "next-intl/server";
import { formatNumber } from "@/lib/format";
import type { Locale } from "@/i18n/config";
import CardPlaceholder from "@/components/shared/CardPlaceholder";
import RecommendedTasksList from "@/components/worker/RecommendedTasksList";
import { recommendedFor } from "@/lib/dashboard-cards";
import { deviceFromUserAgent } from "@/lib/device-type";

/** Holds the space of the card while the server is still reading it (same heights as the loaded card). */
export function RecommendedTasksFallback({ label }: { label: string }) {
  return <CardPlaceholder label={label} className="min-h-[118px]" />;
}

/** "Recommended for you" (or the newest tasks for a worker with no history). Rendered on the server; impressions and clicks are logged by the list. */
export default async function RecommendedTasks({ userId }: { userId: string }) {
  const device = deviceFromUserAgent((await headers()).get("user-agent"));
  const [tr, localeName, data] = await Promise.all([getTranslations("recommended"), getLocale(), recommendedFor(userId, device).catch(() => null)]);
  if (!data || data.tasks.length === 0) return null;
  const shown = data.tasks.slice(0, 5);
  return (
    <section className="bg-white rounded-xl border border-primary/5 shadow-sm p-5 space-y-3" aria-label={tr("label")}>
      <h2 className="font-headline text-lg font-bold text-primary">{data.source === "profile" ? tr("forYou") : tr("newest")}</h2>
      <RecommendedTasksList
        list={data.source === "profile" ? "recommended" : "latest"}
        rows={shown.map((t) => ({ id: String(t._id), title: t.title, coins: tr("coins", { n: formatNumber(t.payableAmount, localeName as Locale) }) }))}
        ids={data.tasks.slice(0, 20).map((t) => String(t._id))}
      />
    </section>
  );
}
