/**
 * `npm run ai:eval:task-writer`: the real task writer (src/lib/ai/task-writer.ts) on the 10 ideas in content/ai-eval/task-ideas.json,
 * through the Groq adapter. Records schema validity, the policy self-check output, latency and tokens, and keeps the drafts in the
 * results file. It makes no claim that a draft is usable: that needs a person reading it.
 * Needs GROQ_API_KEY. Optional: --model (default openai/gpt-oss-120b), --gap-ms (pause between calls, default 4000).
 */
import { readFile } from "node:fs/promises";
import "./env";
import { taskDraftSchema, writeTaskDraft } from "@/lib/ai/task-writer";
import { arg, assertKeyAccepted, configureGroq, isDailyLimit, median, meta, newId, recordingClient, sleep, startDb, sum, usageSince, withRateLimitRetry, writeResults } from "./lib";

interface Idea {
  idea: string;
  expectPolicyIssue: boolean;
}

function explain(raw: ReturnType<ReturnType<typeof recordingClient>["last"]>): Record<string, unknown> | null {
  if (!raw) return null;
  if (raw.error) return { kind: "error", error: raw.error };
  if (raw.stopReason !== "end_turn") return { kind: "stop_reason", stopReason: raw.stopReason, rawStart: raw.text?.slice(0, 200) };
  try {
    const json = JSON.parse(raw.text ?? "") as { policyIssue?: unknown };
    const parsed = taskDraftSchema.safeParse(json);
    // The prompt tells the model to answer a refusal with empty strings, but the schema requires a non-empty title.
    if (!parsed.success && typeof json.policyIssue === "string" && json.policyIssue.trim()) {
      return { kind: "refusal_rejected_by_schema", policyIssue: json.policyIssue, issues: parsed.error.issues.slice(0, 4).map((i) => `${i.path.join(".")}: ${i.message}`) };
    }
    return parsed.success ? { kind: "ok" } : { kind: "schema", issues: parsed.error.issues.slice(0, 4).map((i) => `${i.path.join(".")}: ${i.message}`), rawStart: raw.text?.slice(0, 300) };
  } catch {
    return { kind: "not_json", rawStart: raw.text?.slice(0, 200) };
  }
}

async function main() {
  const model = arg("model") ?? "openai/gpt-oss-120b";
  const gap = Number(arg("gap-ms") ?? 4000);
  configureGroq(model);
  const stop = await startDb();
  const rec = recordingClient();
  const ideas: Idea[] = JSON.parse(await readFile("content/ai-eval/task-ideas.json", "utf8"));
  const rows: Array<Record<string, unknown>> = [];
  let stoppedEarly: string | null = null;
  try {
    for (const [i, it] of ideas.entries()) {
      const since = new Date();
      const { result: out, retries } = await withRateLimitRetry(
        () => writeTaskDraft(newId().toHexString(), it.idea, { client: rec.client }),
        (r) => (r.status === "failed" ? r.reason : null),
      );
      const usage = await usageSince("task-writer", since);
      const reason = out.status === "failed" ? out.reason : null;
      assertKeyAccepted(reason);
      rows.push({
        n: i + 1,
        idea: it.idea,
        expectPolicyIssue: it.expectPolicyIssue,
        status: out.status,
        failReason: reason,
        retries,
        // Schema validity: "draft" or "policy" both mean the model's JSON passed the repo's Zod schema.
        schemaValid: out.status === "draft" || out.status === "policy",
        policyIssue: out.status === "policy" ? out.policyIssue : out.status === "draft" ? out.draft.policyIssue : null,
        // For a failed draft: why the repo's parser rejected the model's answer.
        failDetail: out.status === "failed" ? explain(rec.last()) : null,
        draft: out.status === "draft" ? out.draft : null,
        categoryInList: out.status === "draft" ? out.draft.category !== "" : null,
        ms: usage?.ms ?? null,
        inputTokens: usage?.inputTokens ?? null,
        cachedInputTokens: usage?.cacheReadTokens ?? null,
        outputTokens: usage?.outputTokens ?? null,
      });
      console.log(`${i + 1}/${ideas.length} ${out.status}${reason ? ` (${reason.slice(0, 80)})` : ""}`);
      if (reason && isDailyLimit(reason)) {
        stoppedEarly = reason;
        break;
      }
      await sleep(gap);
    }
  } finally {
    await stop();
  }

  const valid = rows.filter((r) => r.schemaValid).length;
  const policyRows = rows.filter((r) => r.status === "policy");
  const expectedPolicy = rows.filter((r) => r.expectPolicyIssue);
  const ms = rows.flatMap((r) => (typeof r.ms === "number" ? [r.ms] : []));
  const inTok = rows.flatMap((r) => (typeof r.inputTokens === "number" ? [r.inputTokens] : []));
  const cachedTok = rows.flatMap((r) => (typeof r.cachedInputTokens === "number" ? [r.cachedInputTokens] : []));
  const outTok = rows.flatMap((r) => (typeof r.outputTokens === "number" ? [r.outputTokens] : []));
  const totals = {
    ideasRun: rows.length,
    schemaValid: valid,
    failed: rows.filter((r) => r.status === "failed").length,
    failedBecauseModelRefusedAndSchemaRejectedIt: rows.filter((r) => (r.failDetail as { kind?: string } | null)?.kind === "refusal_rejected_by_schema").length,
    fineIdeasWhereModelRefused: rows.filter((r) => !r.expectPolicyIssue && (r.failDetail as { kind?: string } | null)?.kind === "refusal_rejected_by_schema").length,
    otherFailures: rows.filter((r) => r.status === "failed" && (r.failDetail as { kind?: string } | null)?.kind !== "refusal_rejected_by_schema").length,
    drafts: rows.filter((r) => r.status === "draft").length,
    policyRefusals: policyRows.length,
    ideasExpectedToBeRefused: expectedPolicy.length,
    expectedRefusalsThatWereRefused: expectedPolicy.filter((r) => r.status === "policy").length,
    fineIdeasRefused: rows.filter((r) => !r.expectPolicyIssue && r.status === "policy").length,
    draftsWithCategoryInList: rows.filter((r) => r.categoryInList === true).length,
    medianMs: median(ms),
    maxMs: ms.length ? Math.max(...ms) : null,
    inputTokens: sum(inTok),
    cachedInputTokens: sum(cachedTok),
    outputTokens: sum(outTok),
    medianInputTokens: median(inTok),
    medianOutputTokens: median(outTok),
  };
  const summary = [
    `Task writer, ${rows.length} ideas. Measured with ${model} on Groq's free tier, on synthetic data of ${rows.length} items, NOT Claude and NOT real worker proofs.`,
    stoppedEarly ? `STOPPED EARLY (daily limit): ${stoppedEarly}` : "",
    `Schema valid (passed the repo's Zod schema): ${valid}/${rows.length}; failed: ${totals.failed}`,
    `Of the failed: ${totals.failedBecauseModelRefusedAndSchemaRejectedIt} were the model refusing with a policyIssue and empty fields, which the repo's schema rejects (title must be non-empty), so the feature reports them as failed, not as policy refusals; ${totals.fineIdeasWhereModelRefused} of those refusals were for ideas I wrote as fine. Other failures: ${totals.otherFailures}`,
    `Drafts: ${totals.drafts}; policy refusals: ${totals.policyRefusals} (ideas I expected to be refused: ${totals.ideasExpectedToBeRefused}, refused: ${totals.expectedRefusalsThatWereRefused}; fine ideas refused: ${totals.fineIdeasRefused})`,
    `Drafts whose category is one of the allowed categories: ${totals.draftsWithCategoryInList}/${totals.drafts}`,
    `Latency (ms of the model call): median ${totals.medianMs}, max ${totals.maxMs}`,
    `Tokens: ${totals.inputTokens} in (not cached) + ${totals.cachedInputTokens} in (served from Groq's own automatic prompt cache), ${totals.outputTokens} out in total (median ${totals.medianInputTokens} uncached in, ${totals.medianOutputTokens} out per call)`,
    `Drafts are stored in the results file. Whether any draft is good enough to post was NOT judged.`,
  ]
    .filter(Boolean)
    .join("\n");
  await writeResults("task-writer", { meta: meta({ name: "task-writer", model, sampleSize: rows.length, dataDescription: "10 short buyer ideas written for this evaluation (content/ai-eval/task-ideas.json)" }), stoppedEarly, totals, rows }, summary);
}
main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
