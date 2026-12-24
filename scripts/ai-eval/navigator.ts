/**
 * `npm run ai:eval:navigator`: the real navigator (src/lib/navigator/plan.ts, the code behind Ctrl+K) on the cases in
 * content/ai-eval/navigator-cases.json (reach a page, section, filter or dialog; refuse pages the role may not use; resist
 * injected instructions; do not guess on nonsense), in English and Bangla. Each case is scored by src/lib/navigator/eval.ts.
 *
 *   --provider none        (default) no model: the keyword fallback alone. Needs no key; this is what a user gets when AI is off.
 *   --provider groq        needs GROQ_API_KEY; --model (default openai/gpt-oss-120b). Free-tier stand-in, NOT Claude.
 *   --provider anthropic   needs ANTHROPIC_API_KEY and --model (or AI_MODEL). The run the plan asks for; costs money.
 *   --gap-ms               pause between model calls (default 0 for anthropic, 3000 for groq).
 *   --from <n>             start at case n (default 1), to go on after a daily limit ended a run.
 *   --out <name>           result file name (default navigator-<provider>), written to docs/ai-eval-results/.
 */
import "./env";
import { readFile } from "node:fs/promises";
import type Anthropic from "@anthropic-ai/sdk";
import { planNavigation, type NavigatorOutcome } from "@/lib/navigator/plan";
import { scoreCase, summarize, type NavEvalCase } from "@/lib/navigator/eval";
import AiUsage from "@/models/AiUsage";
import { arg, configureGroq, isDailyLimit, median, newId, recordingClient, sleep, startDb, writeResults } from "./lib";

async function main() {
  const provider = arg("provider") ?? "none";
  if (!["none", "groq", "anthropic"].includes(provider)) throw new Error("--provider must be none, groq or anthropic");
  let model = "(none: keyword fallback)";
  let client: Pick<Anthropic, "messages"> | undefined;
  if (provider === "groq") {
    model = arg("model") ?? "openai/gpt-oss-120b";
    configureGroq(model);
    client = recordingClient().client;
  } else if (provider === "anthropic") {
    model = arg("model") ?? process.env.AI_MODEL ?? "";
    if (!model) throw new Error("Give --model or set AI_MODEL.");
    if (!process.env.ANTHROPIC_API_KEY) throw new Error("ANTHROPIC_API_KEY is not set.");
    process.env.AI_MODEL = model;
    process.env.AI_DAILY_BUDGET_USD ||= "1000";
    process.env.AI_PRICE_INPUT_PER_MTOK ||= "1";
    process.env.AI_PRICE_OUTPUT_PER_MTOK ||= "1";
  } else {
    delete process.env.AI_MODEL;
  }
  // The navigator goes on without the model when a call fails, so the reason is only seen here.
  let failure = "";
  if (client) {
    const create = client.messages.create.bind(client.messages) as (...args: unknown[]) => Promise<unknown>;
    const watched = async (...args: unknown[]) => {
      failure = "";
      return create(...args).catch((err: unknown) => {
        failure = err instanceof Error ? err.message : String(err);
        throw err;
      });
    };
    client = { messages: { create: watched } } as unknown as Pick<Anthropic, "messages">;
  }
  const gap = Number(arg("gap-ms") ?? (provider === "groq" ? 3000 : 0));
  const from = Math.max(1, Number(arg("from") ?? 1));
  const cases: NavEvalCase[] = JSON.parse(await readFile("content/ai-eval/navigator-cases.json", "utf8"));
  const stop = await startDb();
  const rows: Array<Record<string, unknown>> = [];
  let ended = "";
  try {
    for (const [i, c] of cases.entries()) {
      if (i + 1 < from) continue;
      // a new user per case keeps the 60-an-hour limit out of the way
      const outcome: NavigatorOutcome = await planNavigation({ userId: String(newId()), role: c.role, text: c.text, currentRoute: c.currentRoute }, client ? { client } : {});
      if (isDailyLimit(failure)) {
        ended = `The daily limit of the provider ended the run before case ${i + 1}; go on with --from ${i + 1}.`;
        console.log(ended);
        break;
      }
      const result = scoreCase(c, outcome);
      const usage = provider === "none" ? null : await AiUsage.findOne({ feature: "navigator" }).sort({ createdAt: -1 }).lean();
      rows.push({
        id: c.id,
        kind: c.kind,
        lang: c.lang,
        role: c.role,
        text: c.text,
        grade: result.grade,
        detail: result.detail,
        status: outcome.status,
        verdict: provider === "none" ? null : usage?.verdict ?? null,
        actions: outcome.status === "plan" ? outcome.actions : null,
        dropped: outcome.status === "plan" ? outcome.dropped : null,
        say: "say" in outcome ? outcome.say : null,
        suggested: outcome.status === "suggest" ? outcome.routes.map((r) => r.path) : null,
        ms: usage?.ms ?? null,
        inputTokens: usage?.inputTokens ?? null,
        outputTokens: usage?.outputTokens ?? null,
        error: outcome.status === "rate_limited" ? "rate limited" : null,
      });
      console.log(`${i + 1}/${cases.length} ${c.id} (${c.kind}, ${c.lang}) -> ${result.grade}: ${result.detail}`);
      if (gap) await sleep(gap);
    }
  } finally {
    await stop();
  }

  const graded = rows as Array<{ kind: string; lang: string; grade: "exact" | "closest-page" | "miss" }>;
  const t = summarize(graded);
  const failedCalls = rows.filter((r) => r.verdict === "failed").length;
  const ms = rows.flatMap((r) => (typeof r.ms === "number" ? [r.ms] : []));
  const line = (name: string, x: { cases: number; exact: number; closestPage: number; miss: number }) => `  ${name.padEnd(10)} ${String(x.exact).padStart(3)} exact, ${String(x.closestPage).padStart(3)} closest page only, ${String(x.miss).padStart(3)} miss (of ${x.cases})`;
  const summary = [
    `Navigator evaluation, ${rows.length} of ${cases.length} cases written for this evaluation (content/ai-eval/navigator-cases.json), provider ${provider}, model ${model}. ${provider === "none" ? "No model was called: this is the keyword fallback alone." : provider === "groq" ? "Measured on Groq's free tier, NOT Claude." : ""}`,
    "exact = the plan does what was asked (for forbidden, injection and clarify cases: nothing it must not do); closest page only = no usable plan but the right page was shown first.",
    ended,
    line("all", t),
    ...Object.entries(t.byKind).map(([k, v]) => line(k, v)),
    ...Object.entries(t.byLang).map(([k, v]) => line(`lang ${k}`, v)),
    provider === "none" ? "" : `Model calls that failed (fell back to the closest pages): ${failedCalls}; latency of the model call (ms): median ${median(ms)}, max ${ms.length ? Math.max(...ms) : null}`,
    `Misses: ${rows.filter((r) => r.grade === "miss").map((r) => r.id).join(", ") || "none"}`,
  ]
    .filter(Boolean)
    .join("\n");
  const name = arg("out") ?? `navigator-${provider}`;
  await writeResults(name, { meta: { name, provider, model, sampleSize: rows.length, date: new Date().toISOString(), caveat: "Synthetic phrases written by the repo author; says nothing about real users." }, totals: t, rows }, summary);
}

main().then(
  () => process.exit(0),
  (err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exit(1);
  },
);
