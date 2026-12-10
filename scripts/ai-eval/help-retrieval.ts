/**
 * `npm run ai:eval:help-retrieval`: no model call. For each question of the help evaluation files, does the repo's retrieval (hashing embedder)
 * return a chunk of the expected article among the top 5 passages the model is shown? It separates "the model never saw the answer" from
 * "the model saw it and declined". Cannot be 100 % for questions with no expected article, which are skipped.
 */
import "./env";
import { readFile } from "node:fs/promises";
import { ingestHelp } from "@/lib/help/ingest";
import { retrieve } from "@/lib/help/retrieve";
import { hashEmbedder } from "@/lib/search/embeddings";
import { startDb, writeResults } from "./lib";

async function main() {
  const stop = await startDb();
  try {
    await ingestHelp(undefined, hashEmbedder);
    const out: Record<string, { answerable: number; expectedArticleInTop5: number; misses: string[] }> = {};
    for (const [lang, file] of [["en", "content/help-eval.json"], ["bn", "content/help-eval-bn.json"]] as const) {
      const qs: Array<{ question: string; expectedDoc: string | null }> = JSON.parse(await readFile(file, "utf8"));
      const r = { answerable: 0, expectedArticleInTop5: 0, misses: [] as string[] };
      for (const q of qs) {
        if (!q.expectedDoc) continue;
        r.answerable++;
        const chunks = await retrieve(q.question, 5, hashEmbedder);
        if (chunks.some((c) => c.docSlug === q.expectedDoc)) r.expectedArticleInTop5++;
        else r.misses.push(`${q.question} (expected ${q.expectedDoc}, got ${[...new Set(chunks.map((c) => c.docSlug))].join(",") || "nothing"})`);
      }
      out[lang] = r;
    }
    const line = (l: string) => `${l}: expected article among the top 5 passages for ${out[l].expectedArticleInTop5} of ${out[l].answerable} answerable questions`;
    await writeResults("help-retrieval", { note: "Retrieval only, hashing embedder, no model. Synthetic: the repo's own evaluation questions.", ...out }, `Help retrieval check (no model call; hashing embedder)\n${line("en")}\n${line("bn")}`);
  } finally {
    await stop();
  }
}
main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
