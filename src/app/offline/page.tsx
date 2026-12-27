import { getTranslations } from "next-intl/server";

export async function generateMetadata() {
  return { title: `${(await getTranslations("offline"))("title")} | TaskHub` };
}

/** Shown by the service worker when a page cannot be reached. It has no account data, so it is safe to keep in the cache. */
export default async function OfflinePage() {
  const t = await getTranslations("offline");
  return (
    <main className="min-h-screen flex items-center justify-center bg-background px-6 text-center">
      <div className="max-w-sm space-y-3">
        <h1 className="font-headline text-2xl font-bold text-primary">{t("title")}</h1>
        <p className="text-primary/70 text-sm">
          {t("body")}
        </p>
      </div>
    </main>
  );
}
