import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { SiGithub } from "react-icons/si";
import Logo from "@/components/ui/Logo";
import { formatNumber } from "@/lib/format";
import { paymentsAreTest } from "@/lib/payments/test-mode";
import { SOURCE_URL } from "@/lib/project-facts";
import type { Locale } from "@/i18n/config";

const COLUMNS = [
  {
    title: "platform",
    links: [
      { href: "/#how-it-works", key: "how" },
      { href: "/tasks", key: "tasks" },
      { href: "/register?role=buyer", key: "post" },
    ],
  },
  {
    title: "company",
    links: [
      { href: "/about", key: "about" },
      { href: "/faq", key: "faq" },
      { href: "/privacy", key: "privacy" },
      { href: "/terms", key: "terms" },
    ],
  },
  {
    title: "contact",
    links: [
      { href: "/contact", key: "form" },
      { href: "/support", key: "support" },
    ],
  },
] as const;

export default async function Footer() {
  const t = await getTranslations("footer");
  const locale = (await getLocale()) as Locale;
  const year = formatNumber(new Date().getFullYear(), locale, { useGrouping: false });
  return (
    <footer className="bg-background border-t border-primary/10 py-16">
      <div className="max-w-7xl mx-auto px-4 md:px-8">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-10 mb-16">
          <div className="space-y-4">
            <Logo size={32} />
            <p className="text-sm font-light text-primary/70 leading-relaxed">{t("tagline")}{paymentsAreTest() && <> {t("testMode")}</>}</p>
          </div>
          {COLUMNS.map((column) => (
            <div key={column.title}>
              <h3 className="font-bold text-primary mb-4 text-sm uppercase tracking-wider">{t(column.title)}</h3>
              <ul className="space-y-2">
                {column.links.map((link) => (
                  <li key={link.key}>
                    <Link href={link.href} className="text-sm text-primary/70 hover:text-primary transition-colors">
                      {t(`links.${link.key}`)}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="border-t border-primary/10 pt-8 flex flex-col md:flex-row justify-between items-center gap-4">
          <p className="text-sm text-primary/70">{t("rights", { year })}</p>
          <div className="flex gap-4">
            <a
              href={SOURCE_URL}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={t("source")}
              title={t("source")}
              className="w-10 h-10 rounded-full border border-primary/10 flex items-center justify-center text-primary hover:bg-primary/5 transition-colors"
            >
              <SiGithub aria-hidden className="text-lg" />
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}
