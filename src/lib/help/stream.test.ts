// @vitest-environment node
/* eslint-disable @typescript-eslint/no-explicit-any -- fake model clients and events are loosely typed */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import mongoose from "mongoose";
import { NextRequest } from "next/server";
import AiUsage from "@/models/AiUsage";
import Withdrawal from "@/models/Withdrawal";
import { startTestDb } from "@/lib/payments/test-utils";
import { resetMemoryLimits } from "@/lib/ratelimit";
import { answerQuestion, DECLINE_TEXT, DECLINE_TEXT_BN, prepareHelp, streamHelpAnswer, type HelpStreamEvent } from "./answer";
import { sseFrame } from "./sse";

const authMock = vi.hoisted(() => vi.fn());
const clientMock = vi.hoisted(() => ({ current: null as unknown }));
vi.mock("@/lib/db", () => ({ connectDB: async () => mongoose }));
vi.mock("@/lib/auth", () => ({ auth: authMock }));
vi.mock("@/lib/ai/client", () => ({ defaultAiClient: () => clientMock.current }));
vi.mock("./retrieve", () => ({
  retrieve: async (q: string) =>
    q.includes("nothing-found") ? [] : [
      { id: "1", docSlug: "coins", docTitle: "Coins", heading: "Buying coins", text: "Buying coins text", score: 1 },
      { id: "2", docSlug: "withdrawals", docTitle: "Withdrawals", heading: "Minimum and limits", text: "The minimum is 200 coins.", score: 1 },
    ],
}));
import { POST as streamPost } from "@/app/api/v1/help/stream/route";
import { POST as askPost } from "@/app/api/v1/help/ask/route";

let db: Awaited<ReturnType<typeof startTestDb>>;
beforeAll(async () => {
  db = await startTestDb("taskhub_help_stream_test");
}, 180_000);
afterAll(async () => {
  await db?.stop();
});
beforeEach(async () => {
  await db.reset();
  await Promise.all([AiUsage.deleteMany({}), Withdrawal.deleteMany({})]);
  resetMemoryLimits();
  process.env.AI_MODEL = "test-model";
  process.env.AI_DAILY_BUDGET_USD = "1";
  process.env.AI_PRICE_INPUT_PER_MTOK = "4";
  process.env.AI_PRICE_OUTPUT_PER_MTOK = "20";
  process.env.ANTHROPIC_API_KEY = "test-key";
});
afterEach(() => {
  for (const k of ["AI_MODEL", "AI_DAILY_BUDGET_USD", "AI_PRICE_INPUT_PER_MTOK", "AI_PRICE_OUTPUT_PER_MTOK", "ANTHROPIC_API_KEY", "HELP_STREAM_TIMEOUT_MS"]) delete process.env[k];
});

const cite = (idx: number) => ({ type: "char_location", document_index: idx, cited_text: "x" });
const message = (content: unknown[], stop = "end_turn") => ({ stop_reason: stop, content, usage: { input_tokens: 1200, output_tokens: 150, cache_read_input_tokens: 0 } });
const textBlock = (text: string, idx?: number) => ({ type: "text", text, ...(idx === undefined ? {} : { citations: [cite(idx)] }) });
const textEvents = (...parts: string[]) => [
  { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } },
  ...parts.map((text) => ({ type: "content_block_delta", index: 0, delta: { type: "text_delta", text } })),
];

interface Script {
  events: any[];
  final?: any;
  /** Throws this after the events were yielded. */
  fail?: Error;
  /** Waits forever after the events (until the request's signal aborts). */
  hang?: boolean;
}
/** A client whose `messages.stream` plays one script per call, like Anthropic's MessageStream. */
function fakeClient(...scripts: Script[]) {
  const signals: AbortSignal[] = [];
  const stream = vi.fn((_params: unknown, options?: { signal?: AbortSignal }) => {
    const script = scripts.shift() ?? { events: textEvents("NO_ANSWER"), final: message([textBlock("NO_ANSWER")]) };
    if (options?.signal) signals.push(options.signal);
    return {
      async *[Symbol.asyncIterator]() {
        for (const e of script.events) {
          await Promise.resolve();
          yield e;
        }
        if (script.fail) throw script.fail;
        if (script.hang)
          await new Promise<void>((_, reject) => options?.signal?.addEventListener("abort", () => reject(new Error("aborted")), { once: true }));
      },
      finalMessage: async () => script.final,
    };
  });
  const create = vi.fn();
  return { client: { messages: { stream, create } } as never, stream, create, signals };
}

async function collect(userId: string, question: string, client: unknown, opts: Parameters<typeof streamHelpAnswer>[1] = {}): Promise<HelpStreamEvent[]> {
  const prep = await prepareHelp(userId, question, { client: client as never });
  const out: HelpStreamEvent[] = [];
  for await (const e of streamHelpAnswer(prep, opts)) out.push(e);
  return out;
}

describe("streamHelpAnswer", () => {
  it("sends the deltas in order, then the citations, then done with the final text and usage; records usage once", async () => {
    const { client, stream } = fakeClient({ events: textEvents("The minimum ", "is 200 ", "coins."), final: message([textBlock("The minimum is 200 coins.", 1)]) });
    const events = await collect("u1", "What is the minimum withdrawal?", client);
    expect(events.map((e) => e.type)).toEqual(["delta", "delta", "delta", "citations", "done"]);
    expect(events.filter((e) => e.type === "delta").map((e: any) => e.text).join("")).toBe("The minimum is 200 coins.");
    expect(events[3]).toEqual({ type: "citations", citations: [{ docSlug: "withdrawals", docTitle: "Withdrawals", heading: "Minimum and limits", href: "/help/withdrawals#minimum-and-limits" }] });
    expect(events[4]).toEqual({ type: "done", text: "The minimum is 200 coins.", declined: false, usage: { inputTokens: 1200, outputTokens: 150, cacheReadTokens: 0 } });
    // The same request as the plain path builds: cited documents, the language line, low effort, the read-only tools.
    const params = (stream.mock.calls[0] as any)[0];
    expect(params.messages[0].content.filter((b: any) => b.type === "document")).toHaveLength(2);
    expect(params.messages[0].content.at(-1).text).toMatch(/Answer language: English/);
    expect(params.output_config).toEqual({ effort: "low" });
    expect(params.tools.map((t: any) => t.name)).toEqual(["get_my_withdrawals", "get_my_submission_status"]);
    expect(await AiUsage.countDocuments({})).toBe(1);
    expect(await AiUsage.findOne({}).lean()).toMatchObject({ feature: "help-bot", verdict: "answered" });
  });

  it("gives the same answer and citations as the plain path for the same model output", async () => {
    const final = message([textBlock("The minimum is 200 coins.", 1)]);
    const plain = await answerQuestion("u1", "What is the minimum withdrawal?", { client: { messages: { create: vi.fn(async () => final) } } as never });
    const events = await collect("u2", "What is the minimum withdrawal?", fakeClient({ events: textEvents("The minimum is 200 coins."), final }).client);
    const done = events.at(-1) as any;
    const citations = events.find((e) => e.type === "citations") as any;
    expect(plain).toMatchObject({ status: "answer", text: done.text, declined: done.declined });
    expect((plain as any).citations).toEqual(citations.citations);
  });

  it("declines on NO_ANSWER without ever showing the marker, in the language of the question", async () => {
    const final = message([textBlock("NO_ANSWER")]);
    const en = await collect("u1", "Can I get a refund on a phone?", fakeClient({ events: textEvents("NO", "_ANS", "WER"), final }).client);
    expect(en.map((e) => e.type)).toEqual(["done"]);
    expect(en[0]).toMatchObject({ declined: true, text: DECLINE_TEXT });
    const bn = await collect("u1", "রিফান্ড কীভাবে পাব?", fakeClient({ events: textEvents("NO_ANSWER"), final }).client);
    expect(bn).toEqual([{ type: "done", text: DECLINE_TEXT_BN, declined: true, usage: expect.any(Object) }]);
    expect(await AiUsage.find({}).lean()).toMatchObject([{ verdict: "declined" }, { verdict: "declined" }]);
  });

  it("an answer with no citations and no tool is ungrounded: done carries the decline text so the client replaces what it showed", async () => {
    const events = await collect("u1", "What is the capital of France?", fakeClient({ events: textEvents("Paris is the capital."), final: message([textBlock("Paris is the capital.")]) }).client);
    expect(events.map((e) => e.type)).toEqual(["delta", "done"]);
    expect(events.at(-1)).toMatchObject({ declined: true, text: DECLINE_TEXT });
  });

  it("nothing retrieved: declines without calling the model and without a usage row", async () => {
    const f = fakeClient();
    const events = await collect("u1", "nothing-found here", f.client);
    expect(events.map((e) => e.type)).toEqual(["delta", "citations", "done"]);
    expect(events.at(-1)).toMatchObject({ declined: true, text: DECLINE_TEXT });
    expect(f.stream).not.toHaveBeenCalled();
    expect(await AiUsage.countDocuments({})).toBe(0);
  });

  it("the budget and the rate limit are checked before the stream, as for the plain path", async () => {
    await AiUsage.create({ feature: "x", model: "m", costUsd: 5 });
    const f = fakeClient();
    expect(await prepareHelp("u1", "hello there", { client: f.client })).toEqual({ status: "early", outcome: { status: "budget" } });
    await AiUsage.deleteMany({});
    for (let i = 0; i < 20; i++) expect((await prepareHelp("u9", "hello there", { client: f.client })).status).toBe("ready");
    expect(await prepareHelp("u9", "hello there", { client: f.client })).toMatchObject({ status: "early", outcome: { status: "rate_limited" } });
    // The stream form of an early failure is one error event.
    expect(await collect("u9", "hello there", f.client)).toEqual([{ type: "error", code: "RATE_LIMITED" }]);
    expect(f.stream).not.toHaveBeenCalled();
  });

  it("an upstream failure midway ends with an error event after the deltas, and records nothing", async () => {
    const f = fakeClient({ events: textEvents("The minimum ", "is"), fail: new Error("upstream reset") });
    const events = await collect("u1", "What is the minimum withdrawal?", f.client);
    expect(events.map((e) => e.type)).toEqual(["delta", "delta", "error"]);
    expect(events.at(-1)).toEqual({ type: "error", code: "AI_FAILED" });
    expect(await AiUsage.countDocuments({})).toBe(0);
  });

  it("a refusal or a cut-off stop is an error, not an answer", async () => {
    const events = await collect("u1", "What is the minimum withdrawal?", fakeClient({ events: textEvents("x"), final: message([textBlock("x")], "max_tokens") }).client);
    expect(events.at(-1)).toEqual({ type: "error", code: "AI_FAILED" });
  });

  it("a client abort aborts the request to the model, ends quietly and records nothing", async () => {
    const f = fakeClient({ events: textEvents("The minimum "), hang: true });
    const ac = new AbortController();
    const prep = await prepareHelp("u1", "What is the minimum withdrawal?", { client: f.client });
    const seen: HelpStreamEvent[] = [];
    for await (const e of streamHelpAnswer(prep, { signal: ac.signal })) {
      seen.push(e);
      ac.abort(); // the browser went away after the first words
    }
    expect(seen.map((e) => e.type)).toEqual(["delta"]);
    expect(f.signals[0].aborted).toBe(true);
    expect(await AiUsage.countDocuments({})).toBe(0);
  });

  it("stopping the consumer early (the response body cancelled) aborts the model request", async () => {
    const f = fakeClient({ events: textEvents("The minimum "), hang: true });
    const prep = await prepareHelp("u1", "What is the minimum withdrawal?", { client: f.client });
    const it = streamHelpAnswer(prep);
    expect((await it.next()).value).toMatchObject({ type: "delta" });
    await it.return(undefined);
    expect(f.signals[0].aborted).toBe(true);
    expect(await AiUsage.countDocuments({})).toBe(0);
  });

  it("the overall timeout aborts a model that goes quiet and ends with an error event", async () => {
    const f = fakeClient({ events: [], hang: true });
    const events = await collect("u1", "What is the minimum withdrawal?", f.client, { timeoutMs: 30 });
    expect(events).toEqual([{ type: "error", code: "AI_FAILED" }]);
    expect(f.signals[0].aborted).toBe(true);
  });

  it("a tool turn: text shown before the tool call is reset, the tool runs read-only for the signed-in user, usage is summed and recorded once", async () => {
    const userId = new mongoose.Types.ObjectId().toString();
    await Withdrawal.collection.insertOne({ workerId: new mongoose.Types.ObjectId(userId), status: "pending", coinRequested: 500, createdAt: new Date() });
    const f = fakeClient(
      {
        events: [...textEvents("Let me look. "), { type: "content_block_start", index: 1, content_block: { type: "tool_use", id: "t1", name: "get_my_withdrawals" } }],
        final: message([textBlock("Let me look. "), { type: "tool_use", id: "t1", name: "get_my_withdrawals", input: {} }], "tool_use"),
      },
      { events: textEvents("It is pending."), final: message([textBlock("It is pending.", 1)]) },
    );
    const events = await collect(userId, "Why is my withdrawal pending?", f.client);
    expect(events.map((e) => e.type)).toEqual(["delta", "reset", "delta", "citations", "done"]);
    const second = (f.stream.mock.calls[1] as any)[0];
    expect(JSON.stringify(second.messages.at(-1))).toContain("\\\"coins\\\":500");
    expect(events.at(-1)).toMatchObject({ text: "It is pending.", usage: { inputTokens: 2400, outputTokens: 300 } });
    expect(await AiUsage.countDocuments({})).toBe(1);
  });
});

describe("the route", () => {
  const post = (path: string, handler: (r: NextRequest) => Promise<Response>, body: unknown) =>
    handler(new NextRequest(`https://app.test/api/v1/help/${path}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }));
  const readAll = async (res: Response) => {
    const reader = res.body!.getReader();
    const dec = new TextDecoder();
    let out = "";
    for (;;) {
      const { value, done } = await reader.read();
      if (done) return out;
      out += dec.decode(value, { stream: true });
    }
  };

  it("frames events as SSE and sets no-store, event-stream and no-buffering headers", async () => {
    authMock.mockResolvedValue({ user: { id: "u1", role: "worker" } });
    clientMock.current = fakeClient({ events: textEvents("The minimum ", "is 200 coins."), final: message([textBlock("The minimum is 200 coins.", 1)]) }).client;
    const res = await post("stream", streamPost as never, { question: "What is the minimum withdrawal?" });
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toMatch(/^text\/event-stream/);
    expect(res.headers.get("cache-control")).toContain("no-store");
    expect(res.headers.get("x-accel-buffering")).toBe("no");
    const raw = await readAll(res);
    expect(raw.startsWith(": open\n\n")).toBe(true);
    const frames = raw.split("\n\n").filter((f) => f.startsWith("event:"));
    expect(frames.map((f) => f.split("\n")[0])).toEqual(["event: delta", "event: delta", "event: citations", "event: done"]);
    expect(frames[0]).toBe(sseFrame({ type: "delta", text: "The minimum " }).trimEnd());
    expect(JSON.parse(frames[3].split("\n")[1].slice(6))).toMatchObject({ text: "The minimum is 200 coins.", declined: false });
  });

  it("fails before the stream with the same statuses as the plain route", async () => {
    clientMock.current = fakeClient().client;
    authMock.mockResolvedValue(null);
    expect((await post("stream", streamPost as never, { question: "How do coins work?" })).status).toBe(401);
    authMock.mockResolvedValue({ user: { id: "u1", role: "worker" } });
    expect((await post("stream", streamPost as never, { question: "hi" })).status).toBe(400);
    delete process.env.AI_MODEL;
    const plain = await post("ask", askPost as never, { question: "How do coins work?" });
    const streamed = await post("stream", streamPost as never, { question: "How do coins work?" });
    expect(streamed.status).toBe(plain.status);
    expect(await streamed.json()).toEqual(await plain.json());
  });
});
