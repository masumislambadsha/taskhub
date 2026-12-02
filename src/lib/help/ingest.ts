import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import HelpChunk from "@/models/HelpChunk";
import { getEmbedder, type Embedder } from "@/lib/search/embeddings";
import { chunkArticle, titleOf } from "./chunk";

export const HELP_DIR = path.join(process.cwd(), "content", "help");

export interface IngestResult {
  articles: number;
  reembedded: string[];
  removed: string[];
}

/**
 * Reads content/help/*.md, chunks each article and stores the chunks with their
 * embeddings. An article whose text and embedding model are unchanged is skipped; a
 * changed one is replaced; one that no longer exists is removed. Safe to run on
 * every deploy.
 */
export async function ingestHelp(dir = HELP_DIR, embedder: Embedder = getEmbedder()): Promise<IngestResult> {
  const files = (await readdir(dir)).filter((f) => f.endsWith(".md")).sort();
  const slugs = files.map((f) => f.replace(/\.md$/, ""));
  const reembedded: string[] = [];

  for (const file of files) {
    const slug = file.replace(/\.md$/, "");
    const markdown = await readFile(path.join(dir, file), "utf8");
    const version = createHash("sha256").update(markdown).digest("hex");
    const current = await HelpChunk.findOne({ docSlug: slug }).select("version embeddingModel").lean();
    if (current?.version === version && current.embeddingModel === embedder.model) continue;

    const title = titleOf(markdown, slug);
    const chunks = chunkArticle(markdown);
    const rows = [];
    for (const [position, c] of chunks.entries()) {
      rows.push({
        docSlug: slug,
        docTitle: title,
        heading: c.heading,
        text: c.text,
        embedding: await embedder.embed(`${title}\n${c.heading}\n${c.text}`),
        embeddingModel: embedder.model,
        version,
        position,
      });
    }
    await HelpChunk.deleteMany({ docSlug: slug });
    await HelpChunk.insertMany(rows);
    reembedded.push(slug);
  }

  const removed = (await HelpChunk.distinct("docSlug", { docSlug: { $nin: slugs } })) as string[];
  if (removed.length) await HelpChunk.deleteMany({ docSlug: { $in: removed } });
  return { articles: files.length, reembedded, removed };
}
