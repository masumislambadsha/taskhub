/**
 * `npm run ai:eval:help-stream`: the streamed help answer against a real model, through the real HTTP routes.
 * Starts an in-memory MongoDB replica set, ingests the help articles (hashing embedder), starts `next dev` on a local port
 * with AI_PROVIDER=groq, registers and signs in a throwaway worker, then asks 3 English and 3 Bangla questions of the
 * evaluation set through `POST /api/v1/help/stream` and again through `POST /api/v1/help/ask`.
 * It records the time to the first `delta` and the total time per question, and compares the streamed result with the plain one
 * (citations and language; the wording can differ because the model is not deterministic).
 * Needs GROQ_API_KEY (the sandbox proxy injects it; the key is never printed or stored). Writes docs/ai-eval-results/help-stream.{json,summary.txt}.
 * Not a test: it calls a real service, so CI does not run it.
 */
import "./env";
import { readFile } from "node:fs/promises";
import { spawn, type ChildProcess } from "node:child_process";
import { randomBytes } from "node:crypto";
import mongoose from "mongoose";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import { ingestHelp } from "@/lib/help/ingest";
import { hashEmbedder } from "@/lib/search/embeddings";
import { parseSse } from "@/lib/help/stream-client";
import { arg, sleep, writeResults } from "./lib";

const PORT = Number(arg("port") ?? 3620);
const BASE = `http://localhost:${PORT}`;
const MODEL = process.env.AI_MODEL || "openai/gpt-oss-120b";
const PASSWORD = "E2e-pass-1234";
const bangla = (s: string) => /[ঀ-৿]/.test(s);

async function waitUp(): Promise<void> {
  const until = Date.now() + 240_000;
  while (Date.now() < until) {
    try {
      if ((await fetch(`${BASE}/api/health`)).status < 500) return;
    } catch {
      // not up yet
    }
    await sleep(1000);
  }
  throw new Error("the dev server did not come up");
}

/** Registers a worker and signs in through NextAuth's credentials callback; returns the cookie header. */
async function signIn(): Promise<string> {
  const email = `stream-${randomBytes(4).toString("hex")}@eval.test`;
  const headers = { "content-type": "application/json", "x-device-id": `eval-${randomBytes(6).toString("hex")}`, "x-real-ip": "10.20.30.40" };
  const reg = await fetch(`${BASE}/api/v1/auth/register`, { method: "POST", headers, body: JSON.stringify({ name: "Stream Eval", email, password: PASSWORD, confirmPassword: PASSWORD, role: "worker" }) });
  if (reg.status !== 201) throw new Error(`register failed: ${reg.status}`);
  const csrfRes = await fetch(`${BASE}/api/auth/csrf`);
  const jar = new Map<string, string>();
  const keep = (res: Response) => res.headers.getSetCookie().forEach((c) => jar.set(c.split("=")[0], c.split(";")[0]));
  keep(csrfRes);
  const { csrfToken } = (await csrfRes.json()) as { csrfToken: string };
  const login = await fetch(`${BASE}/api/auth/callback/credentials`, {
    method: "POST",
    redirect: "manual",
    headers: { "content-type": "application/x-www-form-urlencoded", cookie: [...jar.values()].join("; "), "x-real-ip": "10.20.30.40" },
    body: new URLSearchParams({ csrfToken, email, password: PASSWORD, json: "true" }),
  });
  keep(login);
  const cookie = [...jar.values()].join("; ");
  if (!/session-token/.test(cookie)) throw new Error(`sign-in failed: ${login.status}`);
  return cookie;
}

interface Citation { docSlug: string; heading: string }
interface Run { ms: number; firstDeltaMs?: number; text: string; citations: Citation[]; declined: boolean; deltas?: number; status: number; error?: string }

async function viaStream(cookie: string, question: string): Promise<Run> {
  const t0 = performance.now();
  const res = await fetch(`${BASE}/api/v1/help/stream`, { method: "POST", headers: { "content-type": "application/json", cookie }, body: JSON.stringify({ question }) });
  const run: Run = { ms: 0, text: "", citations: [], declined: false, deltas: 0, status: res.status };
  if (!res.ok || !res.body) return { ...run, ms: performance.now() - t0, error: await res.text() };
  let shown = "";
  for await (const ev of parseSse(res.body)) {
    const d = ev.data as Record<string, unknown>;
    if (ev.event === "delta") {
      run.firstDeltaMs ??= performance.now() - t0;
      run.deltas!++;
      shown += String(d.text);
    } else if (ev.event === "reset") shown = "";
    else if (ev.event === "citations") run.citations = d.citations as Citation[];
    else if (ev.event === "done") {
      run.text = String(d.text);
      run.declined = Boolean(d.declined);
      if (shown !== run.text && !run.declined) run.error = `shown text differs from done.text (${shown.length} vs ${run.text.length} chars)`;
    } else if (ev.event === "error") run.error = String(d.code);
  }
  run.ms = performance.now() - t0;
  return run;
}

async function viaPlain(cookie: string, question: string): Promise<Run> {
  const t0 = performance.now();
  const res = await fetch(`${BASE}/api/v1/help/ask`, { method: "POST", headers: { "content-type": "application/json", cookie }, body: JSON.stringify({ question }) });
  const body = (await res.json().catch(() => ({}))) as { text?: string; citations?: Citation[]; declined?: boolean; error?: string };
  return { ms: performance.now() - t0, text: body.text ?? "", citations: body.citations ?? [], declined: body.declined ?? false, status: res.status, error: res.ok ? undefined : body.error };
}

interface Row {
  question: string;
  language: string;
  stream: { status: number; firstDeltaMs: number | null; totalMs: number; deltas?: number; declined: boolean; citations: string; answerInQuestionLanguage: boolean; text: string; error?: string };
  plain: { status: number; totalMs: number; declined: boolean; citations: string; answerInQuestionLanguage: boolean; text: string; error?: string };
  sameCitations: boolean;
  sameDeclined: boolean;
}

const cites = (r: Run) => r.citations.map((c) => `${c.docSlug}#${c.heading}`).sort().join(" | ");

async function main() {
  if (!process.env.GROQ_API_KEY) throw new Error("GROQ_API_KEY is not set (never print or commit it).");
  const mongod = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  const uri = mongod.getUri("taskhub_stream_eval");
  await mongoose.connect(uri);
  await ingestHelp(undefined, hashEmbedder);
  await mongoose.disconnect();

  const secret = randomBytes(24).toString("hex");
  const env = {
    ...process.env,
    MONGODB_URI: uri,
    NEXTAUTH_SECRET: secret,
    AUTH_SECRET: secret,
    NEXTAUTH_URL: BASE,
    NEXT_PUBLIC_APP_URL: BASE,
    AUTH_TRUST_HOST: "true",
    SOCKET_JWT_SECRET: secret,
    MFA_ENCRYPTION_KEY: randomBytes(32).toString("hex"),
    REDIS_URL: "",
    INLINE_JOBS: "0",
    LOG_LEVEL: "silent",
    NODE_ENV: "development",
    AI_PROVIDER: "groq",
    AI_MODEL: MODEL,
    AI_DAILY_BUDGET_USD: "1000",
    AI_PRICE_INPUT_PER_MTOK: "1",
    AI_PRICE_OUTPUT_PER_MTOK: "1",
    GROQ_MAX_RETRIES: "6",
    GROQ_MAX_RETRY_WAIT_MS: "180000",
  };
  const web: ChildProcess = spawn("npx", ["next", "dev", "-p", String(PORT)], { env: env as NodeJS.ProcessEnv, stdio: "ignore", detached: true });
  const stopWeb = () => {
    try {
      if (web.pid) process.kill(-web.pid, "SIGTERM");
    } catch {
      // already gone
    }
  };
  try {
    await waitUp();
    const cookie = await signIn();
    const en: Array<{ question: string }> = JSON.parse(await readFile("content/help-eval.json", "utf8"));
    const bn: Array<{ question: string }> = JSON.parse(await readFile("content/help-eval-bn.json", "utf8"));
    const questions = [...en.slice(0, 3), ...bn.slice(0, 3)].map((q) => q.question);

    // One warm-up through each route so the dev server's first-compile time is not counted.
    await viaPlain(cookie, "How do coins work?");
    await viaStream(cookie, "How do coins work?");

    const rows: Row[] = [];
    for (const question of questions) {
      const s = await viaStream(cookie, question);
      const p = await viaPlain(cookie, question);
      rows.push({
        question,
        language: bangla(question) ? "bn" : "en",
        stream: { status: s.status, firstDeltaMs: s.firstDeltaMs ? Math.round(s.firstDeltaMs) : null, totalMs: Math.round(s.ms), deltas: s.deltas, declined: s.declined, citations: cites(s), answerInQuestionLanguage: bangla(s.text) === bangla(question), text: s.text, error: s.error },
        plain: { status: p.status, totalMs: Math.round(p.ms), declined: p.declined, citations: cites(p), answerInQuestionLanguage: bangla(p.text) === bangla(question), text: p.text, error: p.error },
        sameCitations: cites(s) === cites(p),
        sameDeclined: s.declined === p.declined,
      });
      console.log(`${rows.length}/${questions.length} first delta ${rows.at(-1)!.stream.firstDeltaMs} ms, stream total ${rows.at(-1)!.stream.totalMs} ms, plain total ${rows.at(-1)!.plain.totalMs} ms`);
    }
    const line = (r: Row, i: number) =>
      `${i + 1}. [${r.language}] first delta ${r.stream.firstDeltaMs} ms, stream total ${r.stream.totalMs} ms (${r.stream.deltas} deltas), plain total ${r.plain.totalMs} ms; ` +
      `citations equal: ${r.sameCitations}; declined equal: ${r.sameDeclined}; language ok (stream/plain): ${r.stream.answerInQuestionLanguage}/${r.plain.answerInQuestionLanguage}${r.stream.error ? `; stream error: ${r.stream.error}` : ""}`;
    await writeResults(
      "help-stream",
      { note: `Measured with ${MODEL} on Groq's free tier, not Claude, n=${rows.length}. Dev server (next dev), one run, local network to the sandbox proxy.`, model: MODEL, rows },
      `Streamed help answer, measured with ${MODEL} on Groq's free tier, not Claude, n=${rows.length}\n${rows.map(line).join("\n")}`,
    );
  } finally {
    stopWeb();
    await mongod.stop();
  }
}

main().then(
  () => process.exit(0),
  (err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exit(1);
  },
);
