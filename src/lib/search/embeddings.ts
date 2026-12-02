import { createHash } from "node:crypto";

/**
 * Turns text into a vector. Two providers:
 * - "voyage": a real embeddings model over HTTPS (set VOYAGE_API_KEY, EMBEDDING_MODEL
 *   and EMBEDDING_DIMENSIONS). This is the one that understands meaning.
 * - "hash": a local, deterministic bag-of-words hashing embedder (no network, no key).
 *   It only matches shared words (plus their stems), NOT meaning. It exists so
 *   search works in development and tests, and as a fallback; never present its
 *   results as semantic.
 * The model name is stored with every vector, because vectors from different models
 * cannot be compared and a model change means re-embedding.
 */
export interface Embedder {
  model: string;
  dimensions: number;
  embed(text: string): Promise<number[]>;
}

export const HASH_DIMENSIONS = 256;
export const HASH_MODEL = `hash-bow-${HASH_DIMENSIONS}`;

const STOP = new Set(["a", "an", "and", "the", "to", "of", "in", "on", "for", "my", "me", "i", "you", "your", "with", "is", "are", "be", "it", "this", "that", "or", "at", "by", "from", "as"]);

/** Lower-cases, splits into words, drops stop words, and crudely stems (plural and -ing/-ed). */
export function tokens(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9ঀ-৿]+/)
    .filter((w) => w.length > 1 && !STOP.has(w))
    .map((w) => w.replace(/(ing|ed|es|s)$/, (m) => (w.length - m.length >= 3 ? "" : m)));
}

function bucket(word: string): { index: number; sign: number } {
  const h = createHash("sha256").update(word).digest();
  return { index: h.readUInt16BE(0) % HASH_DIMENSIONS, sign: h[2] & 1 ? 1 : -1 };
}

export function normalize(v: number[]): number[] {
  const norm = Math.sqrt(v.reduce((s, x) => s + x * x, 0));
  return norm === 0 ? v : v.map((x) => x / norm);
}

export const hashEmbedder: Embedder = {
  model: HASH_MODEL,
  dimensions: HASH_DIMENSIONS,
  async embed(text) {
    const v = new Array<number>(HASH_DIMENSIONS).fill(0);
    for (const w of tokens(text)) {
      const { index, sign } = bucket(w);
      v[index] += sign;
    }
    return normalize(v);
  },
};

export function voyageEmbedder(opts: { apiKey: string; model: string; dimensions: number; fetchImpl?: typeof fetch }): Embedder {
  const doFetch = opts.fetchImpl ?? fetch;
  return {
    model: opts.model,
    dimensions: opts.dimensions,
    async embed(text) {
      const res = await doFetch("https://api.voyageai.com/v1/embeddings", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${opts.apiKey}` },
        body: JSON.stringify({ input: [text.slice(0, 4000)], model: opts.model, output_dimension: opts.dimensions }),
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) throw new Error(`embeddings request failed: ${res.status}`);
      const body = (await res.json()) as { data?: Array<{ embedding?: number[] }> };
      const v = body.data?.[0]?.embedding;
      if (!Array.isArray(v) || v.length !== opts.dimensions) throw new Error("embeddings response has the wrong shape");
      return normalize(v);
    },
  };
}

/** The configured embedder: Voyage when a key is set, otherwise the local hashing one. */
export function getEmbedder(): Embedder {
  const apiKey = process.env.VOYAGE_API_KEY;
  const model = process.env.EMBEDDING_MODEL;
  const dimensions = Number(process.env.EMBEDDING_DIMENSIONS);
  if (apiKey && model && Number.isInteger(dimensions) && dimensions > 0) return voyageEmbedder({ apiKey, model, dimensions });
  return hashEmbedder;
}

/** What gets embedded for a task: the title, the category and what to do. */
export function taskText(t: { title: string; category?: string; details?: string }): string {
  return `${t.title}\n${t.category ?? ""}\n${(t.details ?? "").slice(0, 1500)}`;
}
