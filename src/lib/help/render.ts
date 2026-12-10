import { readFile } from "node:fs/promises";
import path from "node:path";
import { HELP_DIR } from "./ingest";
import type { HelpLang } from "./lang";

export interface ArticleBlock {
  kind: "h2" | "p" | "li";
  text: string;
  id?: string;
}

/** The anchor used by citation links: the heading in lower case with dashes (Bangla letters are kept). Must match answer.ts. */
export function anchorOf(heading: string): string {
  return heading.toLowerCase().replace(/[^a-z0-9\u0980-\u09FF]+/g, "-").replace(/(^-|-$)/g, "");
}

const BN_DIGITS = "০১২৩৪৫৬৭৮৯";
/** Latin digits as Bangla digits, for showing a Bangla article (the stored text and the index keep Latin digits). */
export function banglaDigits(text: string): string {
  return text.replace(/[0-9]/g, (d) => BN_DIGITS[Number(d)]);
}

/** The article's own file for a language, or null when there is none. */
async function readArticle(slug: string, lang: HelpLang, dir: string): Promise<string | null> {
  try {
    return await readFile(path.join(lang === "bn" ? path.join(dir, "bn") : dir, `${slug}.md`), "utf8");
  } catch {
    return null;
  }
}

/**
 * A tiny markdown reader for our own articles: a title, "## " headings, paragraphs and list items. Asks for the
 * visitor's language and falls back to the English article when there is no translation; `lang` says which one came back.
 */
export async function loadArticle(slug: string, wanted: HelpLang = "en", dir = HELP_DIR): Promise<{ title: string; blocks: ArticleBlock[]; lang: HelpLang } | null> {
  if (!/^[a-z0-9-]+$/.test(slug)) return null;
  let lang: HelpLang = wanted;
  let md = wanted === "bn" ? await readArticle(slug, "bn", dir) : null;
  if (md === null) {
    lang = "en";
    md = await readArticle(slug, "en", dir);
  }
  if (md === null) return null;
  const title = /^#\s+(.+)$/m.exec(md)?.[1].trim() ?? slug;
  const blocks: ArticleBlock[] = [];
  for (const line of md.split("\n")) {
    const t = line.trim();
    if (!t || /^#\s/.test(t)) continue;
    const h = /^##\s+(.+)$/.exec(t);
    if (h) blocks.push({ kind: "h2", text: h[1], id: anchorOf(h[1]) });
    else if (/^(-|\d+\.)\s+/.test(t)) blocks.push({ kind: "li", text: t.replace(/^(-|\d+\.)\s+/, "") });
    else blocks.push({ kind: "p", text: t });
  }
  return { title, blocks, lang };
}
