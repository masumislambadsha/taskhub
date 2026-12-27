import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { MdContactSupport, MdHome, MdSearch } from "react-icons/md";

/** What every "this page does not exist" screen says. It has no header: the root page adds one, the sections of the site have their own. */
export default async function NotFoundMessage() {
  const t = await getTranslations("notFound");
  return (
    <div className="max-w-lg w-full mx-auto px-6 py-12 text-center">
      <p aria-hidden className="font-headline font-black text-[8rem] sm:text-[10rem] leading-none text-primary/10 tracking-tighter select-none">
        404
      </p>
      <h1 className="font-headline text-3xl sm:text-4xl font-bold text-primary mt-4">{t("title")}</h1>
      <p className="text-primary/70 text-lg leading-relaxed mt-4">{t("body")}</p>

      <div className="flex flex-col sm:flex-row items-center justify-center gap-4 mt-10">
        <Link
          href="/"
          className="w-full sm:w-auto px-6 py-3.5 bg-primary text-white rounded-lg font-semibold hover:bg-primary/90 transition-colors flex items-center justify-center gap-2"
        >
          <MdHome className="text-xl" />
          {t("home")}
        </Link>
        <Link
          href="/tasks"
          className="w-full sm:w-auto px-6 py-3.5 border border-primary/15 text-primary rounded-lg font-semibold hover:bg-primary/5 transition-colors flex items-center justify-center gap-2"
        >
          <MdSearch className="text-xl" />
          {t("tasks")}
        </Link>
      </div>
      <Link
        href="/support"
        className="mt-8 inline-flex items-center gap-2 text-sm font-semibold text-primary underline decoration-secondary underline-offset-4 hover:decoration-primary transition-colors"
      >
        <MdContactSupport className="text-lg" />
        {t("support")}
      </Link>
    </div>
  );
}
