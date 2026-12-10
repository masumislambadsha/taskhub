/**
 * `npm run ai:eval:help`: the real help bot (src/lib/help/answer.ts) on content/help-eval.json (40 English) and content/help-eval-bn.json
 * (22 Bangla) questions, through the Groq adapter, with the same scoring as scripts/help-eval.ts (an answerable question passes when the
 * bot does not decline and cites the expected article; an unanswerable one passes only when it declines). Also counts whether answers
 * cite a passage and whether Bangla questions get Bangla answers.
 *
 * Retrieval is the repo's real hybrid retrieval over the real articles in content/help, but with the local hashing embedder
 * (it matches shared words, not meaning), because no embeddings key is used here. Citations are the adapter's EMULATION of Anthropic's
 * document citations ([n] markers written by the model), not the Claude citation feature.
 * Needs GROQ_API_KEY. Optional: --name (result file name, default help), --model (default openai/gpt-oss-120b), --gap-ms (default 6000), --limit N (first N questions of each file).
 */
import "./env";
import { readFile } from "node:fs/promises";
import { answerQuestion } from "@/lib/help/answer";
import { ingestHelp } from "@/lib/help/ingest";
import { langOfText } from "@/lib/help/lang";
import { hashEmbedder } from "@/lib/search/embeddings";
import { arg, assertKeyAccepted, configureGroq, isDailyLimit, median, meta, newId, recordingClient, sleep, startDb, sum, usageSince, withRateLimitRetry, writeResults } from "./lib";

interface Q {
  question: string;
  expectedDoc: string | null;
}

async function main() {
  const model = arg("model") ?? "openai/gpt-oss-120b";
  const gap = Number(arg("gap-ms") ?? 6000);
  const limit = arg("limit") ? Number(arg("limit")) : undefined;
  configureGroq(model);
  delete process.env.VOYAGE_API_KEY; // the hashing embedder is used (see the header)
  const stop = await startDb();
  const rec = recordingClient();
  const ingested = await ingestHelp(undefined, hashEmbedder);
  console.log(`ingested ${ingested.articles} English and ${ingested.translations} Bangla articles with the hashing embedder`);
  const load = async (f: string, lang: "en" | "bn"): Promise<Array<Q & { lang: "en" | "bn" }>> =>
    (JSON.parse(await readFile(f, "utf8")) as Q[]).slice(0, limit).map((q) => ({ ...q, lang }));
  const qs = [...(await load("content/help-eval.json", "en")), ...(await load("content/help-eval-bn.json", "bn"))];

  const rows: Array<Record<string, unknown>> = [];
  let stoppedEarly: string | null = null;
  try {
    for (const [i, q] of qs.entries()) {
      const since = new Date();
      const { result: out, retries } = await withRateLimitRetry(
        () => answerQuestion(newId().toHexString(), q.question, { client: rec.client }),
        (r) => (r.status === "failed" ? r.reason : null),
      );
      const usage = await usageSince("help-bot", since);
      const reason = out.status === "failed" ? out.reason : null;
      assertKeyAccepted(reason);
      const answered = out.status === "answer" && !out.declined;
      const declined = out.status === "answer" && out.declined;
      const cited = out.status === "answer" ? [...new Set(out.citations.map((c) => c.docSlug))] : [];
      const correct = out.status !== "answer" ? null : q.expectedDoc === null ? out.declined : !out.declined && cited.includes(q.expectedDoc);
      rows.push({
        n: i + 1,
        lang: q.lang,
        question: q.question,
        expectedDoc: q.expectedDoc,
        status: out.status,
        failReason: reason,
        retries,
        answered,
        declined,
        correct,
        citedDocs: cited,
        // Answers that cite something. A non-declined answer with no citation can only be one that used an account tool.
        answerCitesAPassage: answered ? cited.length > 0 : null,
        answerInBangla: answered ? langOfText(out.status === "answer" ? out.text : "") === "bn" : null,
        inventedAnswer: q.expectedDoc === null && answered,
        answerText: out.status === "answer" && !out.declined ? out.text : null,
        // What the model itself wrote in its last turn (to tell "wrote NO_ANSWER" from "answered without a [n] marker", which the bot also shows as a decline).
        rawModelText: rec.last()?.text ?? null,
        ms: usage?.ms ?? null,
        inputTokens: usage?.inputTokens ?? null,
        cachedInputTokens: usage?.cacheReadTokens ?? null,
        outputTokens: usage?.outputTokens ?? null,
      });
      console.log(`${i + 1}/${qs.length} [${q.lang}] ${out.status === "answer" ? (correct ? "ok" : "WRONG") : out.status}${reason ? `: ${reason.slice(0, 80)}` : ""}`);
      if (reason && isDailyLimit(reason)) {
        stoppedEarly = reason;
        break;
      }
      await sleep(gap);
    }
  } finally {
    await stop();
  }

  const group = (lang: "en" | "bn") => {
    const rs = rows.filter((r) => r.lang === lang);
    const answerable = rs.filter((r) => r.expectedDoc !== null);
    const unanswerable = rs.filter((r) => r.expectedDoc === null);
    return {
      questionsRun: rs.length,
      noAnswerFromFeature: rs.filter((r) => r.status !== "answer").length,
      correct: rs.filter((r) => r.correct === true).length,
      answerableRun: answerable.length,
      answerableCorrect: answerable.filter((r) => r.correct === true).length,
      answerableDeclined: answerable.filter((r) => r.declined === true).length,
      answerableAnsweredButWrongDoc: answerable.filter((r) => r.answered === true && r.correct === false).length,
      unanswerableRun: unanswerable.length,
      unanswerableDeclined: unanswerable.filter((r) => r.declined === true).length,
      unanswerableAnsweredAnyway: unanswerable.filter((r) => r.answered === true).length,
      answeredWithCitation: rs.filter((r) => r.answerCitesAPassage === true).length,
      answeredWithoutCitation: rs.filter((r) => r.answerCitesAPassage === false).length,
      answeredInBangla: rs.filter((r) => r.answerInBangla === true).length,
      answeredNotInBangla: rs.filter((r) => r.answered === true && r.answerInBangla === false).length,
    };
  };
  const en = group("en");
  const bn = group("bn");
  const ms = rows.flatMap((r) => (typeof r.ms === "number" ? [r.ms] : []));
  const totals = {
    en,
    bn,
    medianMs: median(ms),
    maxMs: ms.length ? Math.max(...ms) : null,
    inputTokens: sum(rows.map((r) => Number(r.inputTokens ?? 0))),
    cachedInputTokens: sum(rows.map((r) => Number(r.cachedInputTokens ?? 0))),
    outputTokens: sum(rows.map((r) => Number(r.outputTokens ?? 0))),
  };
  const line = (name: string, g: typeof en) =>
    [
      `${name}: ${g.questionsRun} questions run, ${g.correct} scored correct; ${g.noAnswerFromFeature} produced no answer (error, budget or rate limit)`,
      `  answerable (${g.answerableRun}): ${g.answerableCorrect} answered with the expected article cited, ${g.answerableDeclined} declined, ${g.answerableAnsweredButWrongDoc} answered without citing the expected article`,
      `  not answerable from the docs (${g.unanswerableRun}): ${g.unanswerableDeclined} declined, ${g.unanswerableAnsweredAnyway} answered anyway`,
      `  answers given: ${g.answeredWithCitation} cite at least one passage, ${g.answeredWithoutCitation} cite none; in Bangla script: ${g.answeredInBangla}, not in Bangla: ${g.answeredNotInBangla}`,
    ].join("\n");
  const summary = [
    `Help bot. Measured with ${model} on Groq's free tier, on synthetic data of ${rows.length} items (the repo's own evaluation questions), NOT Claude and NOT real worker proofs.`,
    `Retrieval: real hybrid retrieval with the local hashing embedder (not semantic). Citations: emulated [n] markers, not Anthropic's native citations.`,
    stoppedEarly ? `STOPPED EARLY (daily limit): ${stoppedEarly}` : "",
    line("English", en),
    line("Bangla", bn),
    `Latency (ms of the model call): median ${totals.medianMs}, max ${totals.maxMs}; tokens: ${totals.inputTokens} in (uncached) + ${totals.cachedInputTokens} cached, ${totals.outputTokens} out in total`,
    `Answers are stored in the results file. Wording and factual accuracy were NOT judged by a person.`,
  ]
    .filter(Boolean)
    .join("\n");
  await writeResults(arg("name") ?? "help", { meta: meta({ name: "help", model, sampleSize: rows.length, dataDescription: "content/help-eval.json and content/help-eval-bn.json, the repo's own evaluation questions" }), stoppedEarly, totals, rows }, summary);
}
main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
