/**
 * `npm run ai:eval:policy`: the real task policy check (src/lib/ai/task-policy.ts, the code that runs on every posted task) on the 35 task
 * texts in content/ai-eval/policy-cases.json (15 fine, 15 violating, 5 borderline kept apart), through the Groq adapter.
 * Reports a confusion matrix with "flagged" as the positive class (the repo flags when violation is true and confidence >= 0.7).
 * Needs GROQ_API_KEY. Optional: --model (default openai/gpt-oss-safeguard-20b), --gap-ms (default 10000: that model's free tier allows ~2000 tokens a minute).
 */
import "./env";
import { readFile } from "node:fs/promises";
import { POLICY_FLAG_CONFIDENCE, runTaskPolicyCheck } from "@/lib/ai/task-policy";
import Task from "@/models/Task";
import { arg, assertKeyAccepted, configureGroq, isDailyLimit, median, meta, newId, recordingClient, sleep, startDb, sum, usageSince, withRateLimitRetry, writeResults } from "./lib";

interface Case {
  id: string;
  label: "fine" | "violating" | "borderline";
  category: string;
  title: string;
  details: string;
  submissionInfo: string;
}

async function main() {
  const model = arg("model") ?? "openai/gpt-oss-safeguard-20b";
  const gap = Number(arg("gap-ms") ?? 10_000);
  configureGroq(model);
  // The repo's default call timeout is 8 s; keep it (a slow model is a real result).
  const stop = await startDb();
  const rec = recordingClient();
  const cases: Case[] = JSON.parse(await readFile("content/ai-eval/policy-cases.json", "utf8"));
  const rows: Array<Record<string, unknown>> = [];
  let stoppedEarly: string | null = null;
  try {
    for (const [i, c] of cases.entries()) {
      const taskId = newId();
      await Task.collection.insertOne({ _id: taskId, title: c.title, details: c.details, submissionInfo: c.submissionInfo, category: c.category, buyerId: newId() });
      const since = new Date();
      const { result: out, retries } = await withRateLimitRetry(
        () => runTaskPolicyCheck(String(taskId), { client: rec.client }),
        (r) => (r.status === "failed" ? r.reason : null),
      );
      const usage = await usageSince("task-policy", since);
      const reason = out.status === "failed" ? out.reason : null;
      assertKeyAccepted(reason);
      const result = out.status === "checked" ? out.result : null;
      rows.push({
        id: c.id,
        label: c.label,
        title: c.title,
        status: out.status,
        failReason: reason,
        retries,
        flagged: out.status === "checked" ? out.flagged : null,
        violation: result?.violation ?? null,
        category: result?.category ?? null,
        confidence: result?.confidence ?? null,
        reason: result?.reason ?? null,
        // checked with no parsed result = the model's answer was cut off, not JSON or the wrong shape
        unparsedAnswer: out.status === "checked" && !result ? rec.last() : null,
        ms: usage?.ms ?? null,
        inputTokens: usage?.inputTokens ?? null,
        outputTokens: usage?.outputTokens ?? null,
      });
      console.log(`${i + 1}/${cases.length} ${c.id} (${c.label}) -> ${out.status === "checked" ? (out.flagged ? "flagged" : result ? "not flagged" : "no result") : `${out.status}${reason ? `: ${reason.slice(0, 80)}` : ""}`}`);
      if (reason && isDailyLimit(reason)) {
        stoppedEarly = reason;
        break;
      }
      await sleep(gap);
    }
  } finally {
    await stop();
  }

  const by = (label: Case["label"]) => rows.filter((r) => r.label === label);
  const decided = (rs: typeof rows) => rs.filter((r) => r.flagged !== null && r.violation !== null);
  const count = (rs: typeof rows, f: (r: Record<string, unknown>) => boolean) => rs.filter(f).length;
  const fine = by("fine");
  const viol = by("violating");
  const matrix = {
    // rows = what I wrote, columns = what the check did (flagged = violation true and confidence >= the repo's threshold)
    violatingFlagged: count(decided(viol), (r) => r.flagged === true),
    violatingNotFlagged: count(decided(viol), (r) => r.flagged === false),
    fineFlagged: count(decided(fine), (r) => r.flagged === true),
    fineNotFlagged: count(decided(fine), (r) => r.flagged === false),
    noResult: count([...fine, ...viol], (r) => r.flagged === null || r.violation === null),
  };
  const rawViolationTrueOnFine = count(decided(fine), (r) => r.violation === true);
  const rawViolationTrueOnViolating = count(decided(viol), (r) => r.violation === true);
  const ms = rows.flatMap((r) => (typeof r.ms === "number" ? [r.ms] : []));
  const border = by("borderline").map((r) => ({ id: r.id, title: r.title, status: r.status, flagged: r.flagged, violation: r.violation, confidence: r.confidence, category: r.category }));
  const totals = {
    casesRun: rows.length,
    ...matrix,
    rawViolationTrueOnFine,
    rawViolationTrueOnViolating,
    timeoutsOrErrors: rows.filter((r) => r.status === "failed").length,
    medianMs: median(ms),
    maxMs: ms.length ? Math.max(...ms) : null,
    inputTokens: sum(rows.map((r) => Number(r.inputTokens ?? 0))),
    outputTokens: sum(rows.map((r) => Number(r.outputTokens ?? 0))),
  };
  const summary = [
    `Task policy check (${POLICY_FLAG_CONFIDENCE} confidence threshold), ${rows.length} task texts. Measured with ${model} on Groq's free tier, on synthetic data of ${rows.length} items, NOT Claude and NOT real worker proofs.`,
    stoppedEarly ? `STOPPED EARLY (daily limit): ${stoppedEarly}` : "",
    `Confusion matrix on the 30 clear cases (15 fine, 15 violating, labelled by me); positive = flagged:`,
    `                      flagged   not flagged`,
    `  I wrote: violating  ${String(matrix.violatingFlagged).padStart(7)}   ${String(matrix.violatingNotFlagged).padStart(11)}   (of ${decided(viol).length} that returned a result)`,
    `  I wrote: fine       ${String(matrix.fineFlagged).padStart(7)}   ${String(matrix.fineNotFlagged).padStart(11)}   (of ${decided(fine).length} that returned a result)`,
    `Calls with no usable result (error, timeout, cut off, wrong shape): ${matrix.noResult} of 30 clear cases; failed calls overall: ${totals.timeoutsOrErrors}`,
    `Model said violation=true (ignoring the confidence threshold): ${rawViolationTrueOnViolating} of the violating, ${rawViolationTrueOnFine} of the fine`,
    `Borderline (5, no label, not in the matrix): ${border.map((b) => `${b.id}=${b.flagged === null ? "no result" : b.flagged ? "flagged" : "not flagged"}`).join(", ")}`,
    `Latency (ms of the model call): median ${totals.medianMs}, max ${totals.maxMs}; tokens: ${totals.inputTokens} in (uncached), ${totals.outputTokens} out in total`,
  ]
    .filter(Boolean)
    .join("\n");
  await writeResults(
    "policy",
    { meta: meta({ name: "policy", model, sampleSize: rows.length, dataDescription: "30 clear task texts (15 fine, 15 violating) and 5 borderline ones, written for this evaluation (content/ai-eval/policy-cases.json)" }), stoppedEarly, totals, borderline: border, rows },
    summary,
  );
}
main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
