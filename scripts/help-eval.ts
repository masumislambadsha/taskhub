/**
 * `npm run help:eval`: runs content/help-eval.json (40 English questions) and content/help-eval-bn.json (Bangla questions) through the real help
 * bot and prints correctness. It needs AI_MODEL, ANTHROPIC_API_KEY, an AI budget and its
 * prices, a database with ingested articles, and it spends real money, so it asks for
 * HELP_EVAL_CONFIRM=1. Answerable questions pass when the answer is not a decline and
 * cites the expected article; unanswerable ones pass only when the bot declines.
 * A person must still read the answers: this checks grounding and declining, not wording.
 */
import { readFile } from "node:fs/promises";
import mongoose from "mongoose";
import { answerQuestion } from "@/lib/help/answer";

for (const file of [".env.local", ".env"]) {
  try {
    process.loadEnvFile(file);
  } catch {
    // missing: fine
  }
}
interface Q {
  question: string;
  expectedDoc: string | null;
}
async function main() {
  if (process.env.HELP_EVAL_CONFIRM !== "1") throw new Error("This calls the real API and costs money. Set HELP_EVAL_CONFIRM=1.");
  if (!process.env.MONGODB_URI) throw new Error("MONGODB_URI is not set.");
  await mongoose.connect(process.env.MONGODB_URI);
  const qs: Q[] = [
    ...JSON.parse(await readFile("content/help-eval.json", "utf8")),
    ...JSON.parse(await readFile("content/help-eval-bn.json", "utf8")),
  ];
  let pass = 0;
  let invented = 0;
  const failures: string[] = [];
  for (const [i, q] of qs.entries()) {
    const out = await answerQuestion(`000000000000000000000${String(i).padStart(3, "0")}`, q.question);
    if (out.status !== "answer") {
      failures.push(`${q.question} -> ${out.status}`);
      continue;
    }
    const ok = q.expectedDoc === null ? out.declined : !out.declined && out.citations.some((c) => c.docSlug === q.expectedDoc);
    if (ok) pass++;
    else {
      failures.push(`${q.question} -> ${out.declined ? "declined" : `cited ${out.citations.map((c) => c.docSlug).join(",") || "nothing"}`}`);
      if (q.expectedDoc === null && !out.declined) invented++;
    }
  }
  console.log(`${pass}/${qs.length} correct, ${invented} answers invented for questions the docs do not answer`);
  for (const f of failures) console.log(" -", f);
  await mongoose.disconnect();
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
