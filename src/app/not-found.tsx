import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import NotFoundMessage from "@/components/NotFoundMessage";
import PlainHeader from "@/components/layout/PlainHeader";

export async function generateMetadata(): Promise<Metadata> {
  return { title: `${(await getTranslations("notFound"))("title")} | TaskHub` };
}

/**
 * For every address outside the sections of the site, so it brings its own header.
 * Next.js sends this file along with every page: only import client components here that the pages use anyway.
 */
export default function NotFound() {
  return (
    <div className="min-h-screen bg-background flex flex-col">
      <PlainHeader />
      <main className="flex-grow flex items-center justify-center pb-20">
        <NotFoundMessage />
      </main>
    </div>
  );
}
