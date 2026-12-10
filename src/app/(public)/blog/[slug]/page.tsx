import Link from "next/link";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { posts, getPostBySlug, readMinutes } from "@/blog/posts";
import { formatDate, formatNumber } from "@/lib/format";
import type { Locale } from "@/i18n/config";
import {
  MdArrowBack,
  MdArrowForward,
  MdCalendarMonth,
  MdSchedule,
} from "react-icons/md";

export default async function BlogArticlePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const post = getPostBySlug(slug);
  if (!post) notFound();
  const locale = (await getLocale()) as Locale;
  const t = await getTranslations("blog");

  const related = posts
    .filter((p) => p.slug !== slug)
    .sort((a, b) => {
      const aScore = a.tag === post.tag ? 1 : 0;
      const bScore = b.tag === post.tag ? 1 : 0;
      return bScore - aScore;
    })
    .slice(0, 3);

  return (
    <div className="max-w-7xl mx-auto px-4 md:px-8 py-10 md:py-16">
      <Link
        href="/blog"
        className="inline-flex items-center gap-2 text-sm font-semibold text-primary/70 hover:text-primary transition-colors mb-8"
      >
        <MdArrowBack />
        {t("allArticles")}
      </Link>

      <div className="grid lg:grid-cols-3 gap-10 lg:gap-16">
        <article className="lg:col-span-2">
          <div
            className={`relative h-56 md:h-80 rounded-3xl bg-linear-to-br ${post.gradientAccent} p-8 flex flex-col justify-between mb-8`}
          >
            <span className="self-start bg-white/20 backdrop-blur text-white text-[10px] font-bold uppercase tracking-widest px-3 py-1 rounded-full">
              {t(`tags.${post.tag}`)}
            </span>
            <h1 lang="en" className="font-headline text-3xl md:text-4xl font-extrabold text-white tracking-tight leading-tight max-w-2xl">
              {post.title}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-primary/70 pb-6 border-b border-primary/5 mb-6">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-secondary/10 flex items-center justify-center font-bold text-secondary">
                T
              </div>
              <div>
                <p className="font-semibold text-primary">{t("by")}</p>
              </div>
            </div>
            <span className="flex items-center gap-1.5 ml-auto">
              <MdCalendarMonth />
              {formatDate(post.date, locale, { dateStyle: "long" })}
            </span>
            <span className="flex items-center gap-1.5">
              <MdSchedule />
              {t("readTime", { minutes: formatNumber(readMinutes(post), locale) })}
            </span>
          </div>

          <div lang="en" className="space-y-5">
            {post.body.map((paragraph) => (
              <p
                key={paragraph.slice(0, 24)}
                className="text-primary/75 leading-relaxed"
              >
                {paragraph}
              </p>
            ))}
          </div>

          {post.tips && post.tips.length > 0 && (
            <div className="mt-8 bg-secondary/5 border border-secondary/20 rounded-2xl p-6 md:p-8">
              <h3 className="font-headline font-bold text-primary mb-4">
                {t("keyTakeaways")}
              </h3>
              <ul lang="en" className="space-y-3">
                {post.tips.map((tip) => (
                  <li key={tip} className="flex items-start gap-3">
                    <span className="mt-1.5 w-2 h-2 rounded-full bg-secondary shrink-0" />
                    <span className="text-sm text-primary/70">{tip}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="mt-10 flex flex-col sm:flex-row gap-3 justify-between items-center bg-primary rounded-2xl p-6 md:p-8">
            <div>
              <p className="font-headline font-bold text-white text-lg mb-1">
                {t("ctaTitle")}
              </p>
              <p className="text-white/70 text-sm">
                {t("ctaBody")}
              </p>
            </div>
            <Link
              href="/register"
              className="bg-secondary text-white px-6 py-3 rounded-xl font-bold text-sm hover:scale-95 transition-transform shrink-0"
            >
              {t("getStarted")}
            </Link>
          </div>
        </article>

        <aside className="lg:col-span-1">
          <h2 className="font-headline font-bold text-primary mb-5">
            {t("moreToRead")}
          </h2>
          <div className="space-y-4">
            {related.map((p) => (
              <Link
                key={p.slug}
                href={`/blog/${p.slug}`}
                className="group block bg-white rounded-2xl border border-primary/5 p-4 hover:shadow-md transition-all"
              >
                <div className="flex items-center gap-2 text-[11px] text-primary/70 mb-2">
                  <span className="bg-secondary/10 text-secondary px-2 py-0.5 rounded-full font-semibold uppercase tracking-widest">
                    {t(`tags.${p.tag}`)}
                  </span>
                  <span>{formatDate(p.date, locale)}</span>
                </div>
                <h3 lang="en" className="font-semibold text-primary text-sm leading-snug mb-2 group-hover:text-secondary transition-colors">
                  {p.title}
                </h3>
                <span className="flex items-center gap-1 text-xs font-bold text-primary group-hover:text-secondary">
                  {t("read")}
                  <MdArrowForward className="text-sm" />
                </span>
              </Link>
            ))}
          </div>
        </aside>
      </div>
    </div>
  );
}