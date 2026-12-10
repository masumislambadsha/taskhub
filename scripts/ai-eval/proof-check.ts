/**
 * `npm run ai:eval:proof-check`: the real proof check (src/lib/ai/proof-check.ts) on the SYNTHETIC labelled screenshots made by
 * `npm run ai:eval:proofs:generate` (about 40 images of a made-up social site: good, wrong username, action not done, blank or
 * cropped, unrelated), through the Groq adapter, which uses the vision model for requests that hold an image. Each image comes with
 * the task requirement text and the username the worker states. Reports agreement with my labels, the false "fail" rate on the
 * "good" set, the username comparison outcomes (src/lib/ai/username.ts), latency and tokens.
 * Needs GROQ_API_KEY. Optional: --model (default GROQ_VISION_MODEL or qwen/qwen3.8-27b), --gap-ms (default 8000), --limit N.
 */
import "./env";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { runProofCheck } from "@/lib/ai/proof-check";
import { DEFAULT_GROQ_VISION_MODEL } from "@/lib/ai/providers/groq";
import Submission from "@/models/Submission";
import Task from "@/models/Task";
import { generate, OUT_DIR, type ProofCase, type ProofLabel } from "./generate-proofs";
import { arg, assertKeyAccepted, configureGroq, isDailyLimit, median, meta, newId, recordingClient, sleep, startDb, sum, usageSince, withRateLimitRetry, writeResults } from "./lib";

const LABELS: ProofLabel[] = ["good", "wrong_username", "action_not_done", "blank_or_cropped", "unrelated"];

async function main() {
  const model = arg("model") ?? process.env.GROQ_VISION_MODEL ?? DEFAULT_GROQ_VISION_MODEL;
  const gap = Number(arg("gap-ms") ?? 8000);
  const limit = arg("limit") ? Number(arg("limit")) : undefined;
  process.env.GROQ_VISION_MODEL = model;
  configureGroq(model);
  if (!existsSync(path.join(OUT_DIR, "good-01.png"))) await generate();
  let cases: ProofCase[] = JSON.parse(await readFile("content/ai-eval/proof-manifest.json", "utf8"));
  if (limit) cases = LABELS.flatMap((l) => cases.filter((c) => c.label === l).slice(0, limit));
  const stop = await startDb();
  const rec = recordingClient();
  const rows: Array<Record<string, unknown>> = [];
  let stoppedEarly: string | null = null;
  try {
    for (const [i, c] of cases.entries()) {
      const buyerId = newId();
      const taskId = newId();
      await Task.collection.insertOne({ _id: taskId, title: c.taskTitle, details: c.taskDetails, submissionInfo: c.proofRequirements, buyerId });
      const subId = newId();
      await Submission.collection.insertOne({ _id: subId, taskId, taskTitle: c.taskTitle, taskBuyerId: buyerId, workerId: newId(), details: c.workerAnswer, proofLinks: [], proofImageUrl: `local://${c.file}`, status: "pending", createdAt: new Date() });
      const image = await readFile(path.join(OUT_DIR, c.file));
      const since = new Date();
      const { result: out, retries } = await withRateLimitRetry(
        () => runProofCheck(String(subId), { client: rec.client, fetchImage: async () => image }),
        (r) => (r.status === "failed" ? r.reason : null),
      );
      const usage = await usageSince("proof-check", since);
      const reason = out.status === "failed" ? out.reason : null;
      assertKeyAccepted(reason);
      const checked = out.status === "checked" ? out : null;
      rows.push({
        id: c.id,
        label: c.label,
        note: c.note,
        statedUsername: c.statedUsername,
        visibleUsernameDrawn: c.visibleUsername,
        status: out.status,
        failReason: reason,
        retries,
        verdict: checked?.check.verdict ?? null,
        confidence: checked?.check.confidence ?? null,
        badge: checked ? checked.badge : null,
        detectedUsername: checked?.check.detectedUsername ?? null,
        statedUsernameRead: checked?.check.statedUsername ?? null,
        usernameCheck: checked?.usernameCheck ?? null,
        problems: checked?.check.problems ?? null,
        // checked with verdict unsure and confidence 0 and no requirements is also what an unparsable answer looks like
        rawIfNoStructuredAnswer: checked && checked.check.confidence === 0 && checked.check.requirements.length === 0 ? rec.last() : null,
        ms: usage?.ms ?? null,
        inputTokens: usage?.inputTokens ?? null,
        cachedInputTokens: usage?.cacheReadTokens ?? null,
        outputTokens: usage?.outputTokens ?? null,
      });
      console.log(`${i + 1}/${cases.length} ${c.id} -> ${checked ? `${checked.check.verdict} ${checked.check.confidence} badge=${checked.badge} user=${checked.usernameCheck}` : `${out.status}${reason ? `: ${reason.slice(0, 80)}` : ""}`}`);
      if (reason && isDailyLimit(reason)) {
        stoppedEarly = reason;
        break;
      }
      await sleep(gap);
    }
  } finally {
    await stop();
  }

  const ofLabel = (l: ProofLabel) => rows.filter((r) => r.label === l);
  const checkedOf = (rs: typeof rows) => rs.filter((r) => r.status === "checked");
  const tally = (rs: typeof rows, key: string) => {
    const t: Record<string, number> = {};
    for (const r of rs) t[String(r[key])] = (t[String(r[key])] ?? 0) + 1;
    return t;
  };
  const perLabel = Object.fromEntries(
    LABELS.map((l) => {
      const rs = ofLabel(l);
      return [l, { run: rs.length, noResult: rs.length - checkedOf(rs).length, verdicts: tally(checkedOf(rs), "verdict"), badges: tally(checkedOf(rs), "badge"), usernameChecks: tally(checkedOf(rs), "usernameCheck") }];
    }),
  );
  const good = checkedOf(ofLabel("good"));
  const bad = checkedOf(rows.filter((r) => r.label !== "good"));
  const totals = {
    imagesRun: rows.length,
    imagesWithAResult: checkedOf(rows).length,
    callsThatFailed: rows.filter((r) => r.status === "failed").length,
    // "agreement": good -> verdict pass; every other label -> verdict is not pass (fail or unsure). "strict": others -> verdict fail.
    goodAgreed: good.filter((r) => r.verdict === "pass").length,
    goodChecked: good.length,
    goodFalseFailVerdict: good.filter((r) => r.verdict === "fail").length,
    goodFalseProblemBadge: good.filter((r) => r.badge === "problem").length,
    goodUnsure: good.filter((r) => r.verdict === "unsure").length,
    goodGotGoodBadge: good.filter((r) => r.badge === "good").length,
    badNotPass: bad.filter((r) => r.verdict !== "pass").length,
    badStrictFail: bad.filter((r) => r.verdict === "fail").length,
    badChecked: bad.length,
    badWrongGoodBadge: bad.filter((r) => r.badge === "good").length,
    badLabelsWithPassVerdict: bad.filter((r) => r.verdict === "pass").map((r) => r.id),
    wrongUsernameDetectedAsMismatch: checkedOf(ofLabel("wrong_username")).filter((r) => r.usernameCheck === "mismatch").length,
    goodUsernameMatch: good.filter((r) => r.usernameCheck === "match").length,
    goodUsernameMismatch: good.filter((r) => r.usernameCheck === "mismatch").length,
    goodUsernameUnknown: good.filter((r) => r.usernameCheck === "unknown").length,
    medianMs: median(rows.flatMap((r) => (typeof r.ms === "number" ? [r.ms] : []))),
    maxMs: Math.max(0, ...rows.flatMap((r) => (typeof r.ms === "number" ? [r.ms] : []))),
    inputTokens: sum(rows.map((r) => Number(r.inputTokens ?? 0))),
    cachedInputTokens: sum(rows.map((r) => Number(r.cachedInputTokens ?? 0))),
    outputTokens: sum(rows.map((r) => Number(r.outputTokens ?? 0))),
    medianInputTokens: median(rows.flatMap((r) => (typeof r.inputTokens === "number" ? [r.inputTokens] : []))),
  };
  const summary = [
    `Proof check, ${rows.length} synthetic screenshots of a made-up site. Measured with ${model} on Groq's free tier, on synthetic data of ${rows.length} items, NOT Claude and NOT real worker proofs.`,
    stoppedEarly ? `STOPPED EARLY (daily limit): ${stoppedEarly}` : "",
    `Images with a result: ${totals.imagesWithAResult}/${totals.imagesRun}; failed calls: ${totals.callsThatFailed}`,
    ...LABELS.map((l) => `  ${l}: ${perLabel[l].run} run; verdicts ${JSON.stringify(perLabel[l].verdicts)}; badges ${JSON.stringify(perLabel[l].badges)}; username ${JSON.stringify(perLabel[l].usernameChecks)}${perLabel[l].noResult ? `; no result ${perLabel[l].noResult}` : ""}`),
    `"good" images: ${totals.goodAgreed}/${totals.goodChecked} got verdict pass; false "fail" verdicts ${totals.goodFalseFailVerdict}/${totals.goodChecked}; "possible problem" badges ${totals.goodFalseProblemBadge}/${totals.goodChecked}; unsure ${totals.goodUnsure}; "looks good" badge ${totals.goodGotGoodBadge}`,
    `Other labels (${totals.badChecked} with a result): ${totals.badNotPass} not given pass (${totals.badStrictFail} given fail); given the "looks good" badge by mistake: ${totals.badWrongGoodBadge}${totals.badLabelsWithPassVerdict.length ? ` (${totals.badLabelsWithPassVerdict.join(", ")} got pass)` : ""}`,
    `Username comparison: on wrong-username images ${totals.wrongUsernameDetectedAsMismatch}/${perLabel.wrong_username.run - perLabel.wrong_username.noResult} came out "mismatch"; on good images match ${totals.goodUsernameMatch}, mismatch ${totals.goodUsernameMismatch}, unknown ${totals.goodUsernameUnknown}`,
    `Latency (ms of the model call): median ${totals.medianMs}, max ${totals.maxMs}; tokens: ${totals.inputTokens} in (uncached) + ${totals.cachedInputTokens} cached, ${totals.outputTokens} out in total (median ${totals.medianInputTokens} uncached in per call)`,
  ]
    .filter(Boolean)
    .join("\n");
  await writeResults("proof-check", { meta: meta({ name: "proof-check", model, sampleSize: rows.length, dataDescription: "synthetic screenshots rendered from HTML mock pages of a made-up site (scripts/ai-eval/generate-proofs.ts)" }), stoppedEarly, totals, perLabel, rows }, summary);
}
main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
