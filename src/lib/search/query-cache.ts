import { createHash } from "node:crypto";
import { cachedJson } from "@/lib/response-cache";
import { HASH_MODEL, type Embedder } from "./embeddings";

/** How long a query's embedding is kept. Popular searches repeat, and a real embeddings call costs money and time. */
export const QUERY_EMBEDDING_TTL_SECONDS = 24 * 60 * 60;

/** The cache key of a query: the model and a hash of the query's words, so no search text is stored as a key and a model change never reuses a vector. */
export function queryEmbeddingKey(model: string, query: string): string {
  const normal = query.normalize("NFKC").toLowerCase().replace(/\s+/g, " ").trim();
  return `qemb:${model}:${createHash("sha256").update(normal).digest("hex")}`;
}

/**
 * Embeds a search query, keeping the vector in Redis for 24 hours (shared by every web instance). Same fail-open
 * behaviour as the response cache: with no `REDIS_URL`, or a Redis error, it just embeds. The local hashing embedder
 * is not cached: it is free and instant, so a cache would only add a round trip. A failed embedding is not cached.
 */
export async function embedQuery(embedder: Embedder, query: string): Promise<number[]> {
  if (embedder.model === HASH_MODEL) return embedder.embed(query);
  return cachedJson(queryEmbeddingKey(embedder.model, query), QUERY_EMBEDDING_TTL_SECONDS, () => embedder.embed(query));
}
