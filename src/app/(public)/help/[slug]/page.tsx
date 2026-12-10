import Link from "next/link";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { banglaDigits, loadArticle } from "@/lib/help/render";

/** One help article in the visitor's language; an article with no translation shows in English with a note. */
export default async function HelpArticle({ params }: { params: Promise<{ slug: string }> }) {
  const locale = await getLocale();
  const wanted = locale === "bn" ? "bn" : "en";
  const article = await loadArticle((await params).slug, wanted);
  if (!article) notFound();
  const t = await getTranslations("help");
  const text = (s: string) => (article.lang === "bn" ? banglaDigits(s) : s);
  return (
    <main className="max-w-2xl mx-auto px-4 py-10 space-y-3 text-primary">
      <Link href="/help" className="text-sm text-secondary underline">
        {t("back")}
      </Link>
      {wanted !== article.lang && (
        <p lang="en" className="rounded-lg bg-amber-50 text-amber-900 px-4 py-2 text-sm">
          {t("notTranslated")}
        </p>
      )}
      <article lang={article.lang} className="space-y-3">
        <h1 className="font-headline text-3xl font-bold">{text(article.title)}</h1>
        {article.blocks.map((b, i) =>
          b.kind === "h2" ? (
            <h2 key={i} id={b.id} className="font-headline text-xl font-bold pt-4 scroll-mt-20">
              {text(b.text)}
            </h2>
          ) : b.kind === "li" ? (
            <p key={i} className="pl-4 text-primary/80">
              • {text(b.text)}
            </p>
          ) : (
            <p key={i} className="text-primary/80">
              {text(b.text)}
            </p>
          ),
        )}
      </article>
    </main>
  );
}
