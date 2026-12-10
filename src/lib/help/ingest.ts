import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import HelpChunk from "@/models/HelpChunk";
import { getEmbedder, type Embedder } from "@/lib/search/embeddings";
import { chunkArticle, titleOf } from "./chunk";
import { OVERVIEW_HEADING, type HelpLang } from "./lang";

export const HELP_DIR = path.join(process.cwd(), "content", "help");

export interface IngestResult {
  /** English articles (content/help/*.md). */
  articles: number;
  /** Bangla articles (content/help/bn/*.md). */
  translations: number;
  /** What was embedded this time: "coins" for English, "bn/coins" for Bangla. */
  reembedded: string[];
  removed: string[];
}

async function listArticles(dir: string): Promise<string[]> {
  try {
    return (await readdir(dir)).filter((f) => f.endsWith(".md")).sort();
  } catch {
    return [];
  }
}

/**
 * Reads content/help/*.md (English) and content/help/bn/*.md (Bangla), chunks each article and stores the chunks
 * with their embeddings and their `lang`. An article whose text and embedding model are unchanged is skipped; a
 * changed one is replaced; one that no longer exists is removed. Safe to run on every deploy.
 */
export async function ingestHelp(dir = HELP_DIR, embedder: Embedder = getEmbedder()): Promise<IngestResult> {
  // Chunks stored before translations existed have no `lang` (they are English) and a unique index without it.
  await HelpChunk.updateMany({ lang: { $exists: false } }, { $set: { lang: "en" } });
  await HelpChunk.syncIndexes();

  const reembedded: string[] = [];
  const removed: string[] = [];
  const counts: Record<HelpLang, number> = { en: 0, bn: 0 };

  for (const lang of ["en", "bn"] as const) {
    const folder = lang === "bn" ? path.join(dir, "bn") : dir;
    const files = await listArticles(folder);
    const slugs = files.map((f) => f.replace(/\.md$/, ""));
    counts[lang] = files.length;
    const label = (slug: string) => (lang === "bn" ? `bn/${slug}` : slug);

    for (const file of files) {
      const slug = file.replace(/\.md$/, "");
      const markdown = await readFile(path.join(folder, file), "utf8");
      if (await ingestOne(slug, lang, markdown, embedder)) reembedded.push(label(slug));
    }
    const gone = (await HelpChunk.distinct("docSlug", { lang, docSlug: { $nin: slugs } })) as string[];
    if (gone.length) await HelpChunk.deleteMany({ lang, docSlug: { $in: gone } });
    removed.push(...gone.map(label));
  }
  return { articles: counts.en, translations: counts.bn, reembedded, removed };
}

/** Embeds one article unless its text and embedding model are unchanged. Returns true when it did. */
async function ingestOne(slug: string, lang: HelpLang, markdown: string, embedder: Embedder): Promise<boolean> {
    const version = createHash("sha256").update(markdown).digest("hex");
    const current = await HelpChunk.findOne({ docSlug: slug, lang }).select("version embeddingModel").lean();
    if (current?.version === version && current.embeddingModel === embedder.model) return false;

    const title = titleOf(markdown, slug);
    const chunks = chunkArticle(markdown, OVERVIEW_HEADING[lang]);
    const rows = [];
    for (const [position, c] of chunks.entries()) {
      rows.push({
        docSlug: slug,
        lang,
        docTitle: title,
        heading: c.heading,
        text: c.text,
        embedding: await embedder.embed(`${title}\n${c.heading}\n${c.text}`),
        embeddingModel: embedder.model,
        version,
        position,
      });
    }
    await HelpChunk.deleteMany({ docSlug: slug, lang });
    await HelpChunk.insertMany(rows);
    return true;
}
