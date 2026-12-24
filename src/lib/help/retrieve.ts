import HelpChunk from "@/models/HelpChunk";
import { getEmbedder, tokens, type Embedder } from "@/lib/search/embeddings";
import { cosine, reciprocalRankFusion } from "@/lib/search/vector";
import { loadHelpIfEmpty } from "./first-use";
import { langOfText, type HelpLang } from "./lang";

export interface RetrievedChunk {
  id: string;
  docSlug: string;
  lang?: HelpLang;
  docTitle: string;
  heading: string;
  text: string;
  score: number;
}

/**
 * The top chunks for a question: vector similarity and keyword overlap, merged by
 * reciprocal rank fusion (as in 4.1). The knowledge base is a few hundred chunks, so
 * both rankings are computed exactly in the application. A question in Bangla script searches the Bangla chunks, any
 * other question the English ones; when the question's language has no chunks at all (translations not ingested yet)
 * the English chunks are used so the bot still answers. With no chunks in either, the articles are loaded first if this
 * is an app without a worker (see `loadHelpIfEmpty`).
 */
export async function retrieve(question: string, k = 5, embedder: Embedder = getEmbedder(), lang: HelpLang = langOfText(question)): Promise<RetrievedChunk[]> {
  const stored = async () => {
    const own = await HelpChunk.find({ embeddingModel: embedder.model, lang }).select("+embedding").lean();
    if (own.length > 0 || lang === "en") return own;
    return HelpChunk.find({ embeddingModel: embedder.model, lang: "en" }).select("+embedding").lean();
  };
  let chunks = await stored();
  if (chunks.length === 0 && (await loadHelpIfEmpty(embedder))) chunks = await stored();
  if (chunks.length === 0) return [];
  const q = await embedder.embed(question);
  const words = new Set(tokens(question));

  const byVector = chunks
    .map((c) => ({ id: String(c._id), s: cosine(q, c.embedding) }))
    .filter((c) => c.s > 0)
    .sort((a, b) => b.s - a.s)
    .slice(0, 20)
    .map((c) => c.id);
  const byKeyword = chunks
    .map((c) => ({ id: String(c._id), s: tokens(`${c.docTitle} ${c.heading} ${c.text}`).filter((w) => words.has(w)).length }))
    .filter((c) => c.s > 0)
    .sort((a, b) => b.s - a.s)
    .slice(0, 20)
    .map((c) => c.id);

  const by = new Map(chunks.map((c) => [String(c._id), c]));
  return reciprocalRankFusion([byVector, byKeyword])
    .slice(0, k)
    .flatMap((f) => {
      const c = by.get(f.id);
      return c ? [{ id: f.id, docSlug: c.docSlug, lang: c.lang ?? "en", docTitle: c.docTitle, heading: c.heading, text: c.text, score: f.score }] : [];
    });
}
