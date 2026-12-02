import Link from "next/link";
import { notFound } from "next/navigation";
import { loadArticle } from "@/lib/help/render";

export default async function HelpArticle({ params }: { params: Promise<{ slug: string }> }) {
  const article = await loadArticle((await params).slug);
  if (!article) notFound();
  return (
    <main className="max-w-2xl mx-auto px-4 py-10 space-y-3 text-primary">
      <Link href="/help" className="text-sm text-secondary underline">
        Back to help
      </Link>
      <h1 className="font-headline text-3xl font-bold">{article.title}</h1>
      {article.blocks.map((b, i) =>
        b.kind === "h2" ? (
          <h2 key={i} id={b.id} className="font-headline text-xl font-bold pt-4 scroll-mt-20">
            {b.text}
          </h2>
        ) : b.kind === "li" ? (
          <p key={i} className="pl-4 text-primary/80">
            • {b.text}
          </p>
        ) : (
          <p key={i} className="text-primary/80">
            {b.text}
          </p>
        ),
      )}
    </main>
  );
}
