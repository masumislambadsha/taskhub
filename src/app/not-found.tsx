import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import Link from "next/link";
import NotFoundMessage from "@/components/NotFoundMessage";
import LanguageSwitcher from "@/components/ui/LanguageSwitcher";
import Logo from "@/components/ui/Logo";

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
      <header className="p-6 flex items-center justify-between">
        <Link href="/" aria-label="TaskHub" className="flex items-center">
          <Logo size={32} />
        </Link>
        <LanguageSwitcher />
      </header>
      <main className="flex-grow flex items-center justify-center pb-20">
        <NotFoundMessage />
      </main>
    </div>
  );
}
