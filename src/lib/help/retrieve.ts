import HelpChunk from "@/models/HelpChunk";
import { getEmbedder, tokens, type Embedder } from "@/lib/search/embeddings";
import { cosine, reciprocalRankFusion } from "@/lib/search/vector";

export interface RetrievedChunk {
  id: string;
  docSlug: string;
  docTitle: string;
  heading: string;
  text: string;
  score: number;
}

/**
 * The top chunks for a question: vector similarity and keyword overlap, merged by
 * reciprocal rank fusion (as in 4.1). The knowledge base is a few hundred chunks, so
 * both rankings are computed exactly in the application.
 */
export async function retrieve(question: string, k = 5, embedder: Embedder = getEmbedder()): Promise<RetrievedChunk[]> {
  const chunks = await HelpChunk.find({ embeddingModel: embedder.model }).select("+embedding").lean();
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
      return c ? [{ id: f.id, docSlug: c.docSlug, docTitle: c.docTitle, heading: c.heading, text: c.text, score: f.score }] : [];
    });
}
