/**
 * Shared helpers for the `ai:eval:*` scripts. Every script calls the REAL Groq API through the repo's real feature code
 * (src/lib/ai/*, src/lib/help/answer.ts) with `AI_PROVIDER=groq`, against a throwaway in-memory MongoDB. Nothing here
 * ever prints or stores the API key: the key is only read from GROQ_API_KEY by the adapter, which sends it as a bearer header.
 */
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose from "mongoose";
import type Anthropic from "@anthropic-ai/sdk";
import { createGroqClient } from "@/lib/ai/providers/groq";
import AiUsage from "@/models/AiUsage";

export const RESULTS_DIR = path.join(process.cwd(), "docs", "ai-eval-results");

export const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

/** Selects the Groq adapter and gives the budget guard something to work with (the prices are placeholders: cost is not reported). */
export function configureGroq(model: string): void {
  if (!process.env.GROQ_API_KEY) throw new Error("GROQ_API_KEY is not set. It is sent as the bearer token to Groq; never commit or print it.");
  process.env.AI_PROVIDER = "groq";
  process.env.AI_MODEL = model;
  process.env.AI_DAILY_BUDGET_USD ||= "1000";
  process.env.AI_PRICE_INPUT_PER_MTOK ||= "1";
  process.env.AI_PRICE_OUTPUT_PER_MTOK ||= "1";
  process.env.GROQ_MAX_RETRIES ||= "6";
  // Nobody waits for a page here: ride out the limit per minute.
  process.env.GROQ_MAX_RETRY_WAIT_MS ||= "180000";
  process.env.LOG_LEVEL ||= "silent";
}

export async function startDb(): Promise<() => Promise<void>> {
  const mongod = await MongoMemoryServer.create({ instance: { launchTimeout: 60_000 } });
  await mongoose.connect(mongod.getUri(), { dbName: "ai_eval" });
  return async () => {
    await mongoose.disconnect();
    await mongod.stop();
  };
}

export const newId = () => new mongoose.Types.ObjectId();

/** How long to wait when a failure reason says the provider rate-limited us, or null when it was not a rate limit. */
export function rateLimitWaitMs(reason: string): number | null {
  if (!/\b429\b|rate limit/i.test(reason)) return null;
  const m = /retry after ([\d.]+)s/i.exec(reason);
  return Math.min(Math.max(Number(m?.[1] ?? 20), 2), 120) * 1000 + 1000;
}

/** Runs `fn` again after a rate-limit failure (honouring Retry-After). `failReason` returns the reason of a failed outcome. */
export async function withRateLimitRetry<T>(fn: () => Promise<T>, failReason: (r: T) => string | null, maxTries = 6): Promise<{ result: T; retries: number }> {
  let retries = 0;
  for (;;) {
    const result = await fn();
    const wait = rateLimitWaitMs(failReason(result) ?? "");
    if (wait === null || retries >= maxTries) return { result, retries };
    retries++;
    console.log(`  rate limited, waiting ${Math.round(wait / 1000)}s (retry ${retries}/${maxTries})`);
    await sleep(wait);
  }
}

export interface UsageRow {
  /** Prompt tokens that were not served from Groq's automatic prompt cache. */
  inputTokens: number;
  /** Prompt tokens Groq served from its own automatic cache (not Anthropic's cache_control). */
  cacheReadTokens: number;
  outputTokens: number;
  ms: number;
  verdict?: string;
}
/** The newest logged call of a feature since `since` (null when the call logged nothing, for example after an error). */
export async function usageSince(feature: string, since: Date): Promise<UsageRow | null> {
  const row = await AiUsage.findOne({ feature, createdAt: { $gte: since } }).sort({ createdAt: -1 }).lean();
  return row ? { inputTokens: row.inputTokens, cacheReadTokens: row.cacheReadTokens, outputTokens: row.outputTokens, ms: row.ms, verdict: row.verdict } : null;
}

export function median(xs: number[]): number | null {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2);
}
export const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

export function meta(over: { name: string; model: string; visionModel?: string; sampleSize: number; dataDescription: string }) {
  return {
    ...over,
    provider: "groq",
    date: new Date().toISOString(),
    caveat: `Measured with ${over.visionModel ?? over.model} on Groq's free tier, on synthetic data of ${over.sampleSize} items. NOT Claude and NOT real worker proofs.`,
  };
}

export async function writeResults(name: string, data: unknown, summary: string): Promise<void> {
  await mkdir(RESULTS_DIR, { recursive: true });
  await writeFile(path.join(RESULTS_DIR, `${name}.json`), JSON.stringify(data, null, 2) + "\n");
  await writeFile(path.join(RESULTS_DIR, `${name}.summary.txt`), summary.trimEnd() + "\n");
  console.log(`\n${summary}\nwrote docs/ai-eval-results/${name}.json and ${name}.summary.txt`);
}

export interface RawCall {
  stopReason: string | null;
  text: string | null;
  error: string | null;
}
/**
 * The same Groq client the repo's default path would use, wrapped so the evaluation can keep the model's raw text of the last
 * call. Needed to say WHY a feature counted an answer as unusable (cut off, not JSON, wrong shape), which the features hide.
 */
export function recordingClient(): { client: Pick<Anthropic, "messages">; last: () => RawCall | null } {
  const inner = createGroqClient();
  let last: RawCall | null = null;
  const create = async (params: unknown, options?: unknown) => {
    try {
      const res = (await (inner.messages.create as (p: unknown, o?: unknown) => Promise<{ stop_reason: string; content: Array<{ type: string; text?: string }> }>)(params, options)) as {
        stop_reason: string;
        content: Array<{ type: string; text?: string }>;
      };
      last = { stopReason: res.stop_reason, text: res.content.flatMap((b) => (b.type === "text" && b.text ? [b.text] : [])).join(""), error: null };
      return res;
    } catch (err) {
      last = { stopReason: null, text: null, error: err instanceof Error ? err.message : String(err) };
      throw err;
    }
  };
  return { client: { messages: { create } } as unknown as Pick<Anthropic, "messages">, last: () => last };
}

/** A rejected key (401/403) makes every later call fail too: stop instead of recording a table of errors. */
export function assertKeyAccepted(reason: string | null | undefined): void {
  if (reason && /Groq API (401|403)/.test(reason)) throw new Error(`Groq rejected the request (${reason.slice(0, 120)}). Check GROQ_API_KEY and, from a sandbox, NODE_USE_ENV_PROXY=1.`);
}

/** The shape of the loop in every script: a daily limit stops the run and keeps the partial results. */
export function isDailyLimit(reason: string): boolean {
  return /per day|daily|TPD|RPD/i.test(reason) && /429|rate limit/i.test(reason);
}
