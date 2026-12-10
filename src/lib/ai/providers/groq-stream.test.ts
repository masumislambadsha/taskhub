// @vitest-environment node
/* eslint-disable @typescript-eslint/no-explicit-any -- the fake server and the adapter output are loosely typed JSON */
import http from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createGroqClient, GroqApiError, MarkerStripper } from "./groq";

interface Seen {
  headers: http.IncomingHttpHeaders;
  body: Record<string, any>;
  closed: boolean;
}
let server: http.Server;
let baseUrl = "";
let seen: Seen[] = [];
let replies: Array<(res: http.ServerResponse) => void> = [];

const sseHead = { "content-type": "text/event-stream", "cache-control": "no-cache" };
const chunk = (delta: Record<string, unknown>, finish: string | null = null, extra: Record<string, unknown> = {}) =>
  `data: ${JSON.stringify({ id: "c1", model: "m", choices: [{ index: 0, delta, finish_reason: finish }], ...extra })}\n\n`;
const usageChunk = (usage: Record<string, unknown> = { prompt_tokens: 100, completion_tokens: 20 }) => `data: ${JSON.stringify({ id: "c1", model: "m", choices: [], usage })}\n\n`;
/** Replies with the given SSE text pieces (each its own TCP write), then ends. */
const sse = (...pieces: string[]) => (res: http.ServerResponse) => {
  res.writeHead(200, sseHead);
  for (const p of pieces) res.write(p);
  res.end();
};
const json = (status: number, body: unknown, headers: Record<string, string> = {}) => (res: http.ServerResponse) => {
  res.writeHead(status, { "content-type": "application/json", ...headers });
  res.end(JSON.stringify(body));
};

beforeAll(async () => {
  server = http.createServer((req, res) => {
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      const entry: Seen = { headers: req.headers, body: raw ? JSON.parse(raw) : {}, closed: false };
      seen.push(entry);
      res.on("close", () => (entry.closed = true));
      replies[Math.min(seen.length - 1, replies.length - 1)](res);
    });
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}/openai/v1`;
});
afterAll(() => {
  server.closeAllConnections();
  return new Promise<void>((r) => server.close(() => r()));
});
beforeEach(() => {
  seen = [];
  replies = [];
});

const client = (over: Parameters<typeof createGroqClient>[0] = {}) => createGroqClient({ apiKey: "k-test", baseUrl, sleep: async () => {}, ...over });
const open = (c: ReturnType<typeof createGroqClient>, params: Record<string, unknown>, options?: Record<string, unknown>) => (c.messages.stream as (p: unknown, o?: unknown) => any)(params, options);
const base = { model: "m", max_tokens: 100, system: "sys", messages: [{ role: "user", content: "hi" }] };
const withDocs = {
  ...base,
  messages: [{ role: "user", content: [{ type: "document", title: "A", source: { type: "text", data: "a text" } }, { type: "document", title: "B", source: { type: "text", data: "b text" } }, { type: "text", text: "q" }] }],
};
async function drain(stream: any): Promise<any[]> {
  const out: any[] = [];
  for await (const e of stream) out.push(e);
  return out;
}

describe("groq adapter: streaming", () => {
  it("asks Groq for a stream with usage, yields Anthropic-style events in order, and finalMessage is the same message", async () => {
    replies = [sse(chunk({ role: "assistant", content: "" }), chunk({ content: "The min" }), chunk({ content: "imum is 200." }), chunk({}, "stop"), usageChunk(), "data: [DONE]\n\n")];
    const stream = open(client(), base);
    const events = await drain(stream);
    expect(seen[0].body).toMatchObject({ stream: true, stream_options: { include_usage: true }, model: "m" });
    expect(seen[0].headers.authorization).toBe("Bearer k-test");
    expect(events.map((e) => e.type)).toEqual(["message_start", "content_block_start", "content_block_delta", "content_block_delta", "content_block_stop", "message_delta", "message_stop"]);
    expect(events.filter((e) => e.delta?.type === "text_delta").map((e) => e.delta.text).join("")).toBe("The minimum is 200.");
    const message = await stream.finalMessage();
    expect(message).toMatchObject({ stop_reason: "end_turn", content: [{ type: "text", text: "The minimum is 200." }], usage: { input_tokens: 100, output_tokens: 20 } });

    // The non-streaming call over the same model output gives the same message content.
    replies = [json(200, { id: "c1", model: "m", choices: [{ message: { role: "assistant", content: "The minimum is 200." }, finish_reason: "stop" }], usage: { prompt_tokens: 100, completion_tokens: 20 } })];
    seen = [];
    const created = await (client().messages.create as any)(base);
    expect(created.content).toEqual(message.content);
    expect(created.usage).toEqual(message.usage);
  });

  it("finalMessage alone reads the whole stream", async () => {
    replies = [sse(chunk({ content: "ok" }), chunk({}, "stop"), "data: [DONE]\n\n")];
    expect((await open(client(), base).finalMessage()).content).toEqual([{ type: "text", text: "ok" }]);
  });

  it("handles SSE events split across TCP writes and CRLF framing", async () => {
    const whole = chunk({ content: "hello world" }) + chunk({}, "stop") + "data: [DONE]\n\n";
    const cut = whole.indexOf("lo wo");
    replies = [sse(whole.slice(0, cut), whole.slice(cut).replace(/\n\n/g, "\r\n\r\n"))];
    expect((await open(client(), base).finalMessage()).content[0].text).toBe("hello world");
  });

  it("hides [n] markers from the streamed text, even split across chunks, and resolves citations after the stream ends", async () => {
    replies = [sse(chunk({ content: "The minimum is 200 coins [" }), chunk({ content: "2]. Fees apply 【1" }), chunk({ content: "】 and [9]." }), chunk({}, "stop"), usageChunk(), "data: [DONE]\n\n")];
    const stream = open(client(), withDocs);
    const events = await drain(stream);
    const shown = events.filter((e) => e.delta?.type === "text_delta").map((e) => e.delta.text).join("");
    expect(shown).toBe("The minimum is 200 coins. Fees apply and [9].");
    const citationEvents = events.filter((e) => e.delta?.type === "citations_delta");
    expect(citationEvents.map((e) => e.delta.citation.document_index)).toEqual([0, 1]);
    // The citations arrive after the last text delta, before the block closes.
    const lastText = events.map((e) => e.delta?.type).lastIndexOf("text_delta");
    expect(events.findIndex((e) => e.delta?.type === "citations_delta")).toBeGreaterThan(lastText);
    const message = await stream.finalMessage();
    expect(message.content[0].text).toBe(shown);
    expect(message.content[0].citations.map((c: any) => c.document_index)).toEqual([0, 1]);
  });

  it("assembles a streamed tool call from argument fragments", async () => {
    const call = (fn: Record<string, unknown>, extra: Record<string, unknown> = {}) => chunk({ tool_calls: [{ index: 0, ...extra, function: fn }] });
    replies = [sse(call({ name: "get_my_withdrawals", arguments: "" }, { id: "call_1", type: "function" }), call({ arguments: '{"n":' }), call({ arguments: "3}" }), chunk({}, "tool_calls"), "data: [DONE]\n\n")];
    const stream = open(client(), { ...base, tools: [{ name: "get_my_withdrawals", description: "d", input_schema: { type: "object", properties: {} } }] });
    const events = await drain(stream);
    expect(events.find((e) => e.type === "content_block_start")).toMatchObject({ content_block: { type: "tool_use", id: "call_1", name: "get_my_withdrawals" } });
    expect(await stream.finalMessage()).toMatchObject({ stop_reason: "tool_use", content: [{ type: "tool_use", id: "call_1", name: "get_my_withdrawals", input: { n: 3 } }] });
  });

  it("retries a 429 before the stream starts, honouring Retry-After, then streams", async () => {
    const waits: number[] = [];
    replies = [json(429, { error: { message: "slow down" } }, { "retry-after": "2" }), sse(chunk({ content: "ok" }), chunk({}, "stop"), "data: [DONE]\n\n")];
    const message = await open(client({ sleep: async (ms) => void waits.push(ms) }), base).finalMessage();
    expect(waits).toEqual([2000]);
    expect(message.content[0].text).toBe("ok");
    expect(seen).toHaveLength(2);
  });

  it("a 429 that keeps coming is an error with the status and retry-after, for iteration and for finalMessage", async () => {
    replies = [json(429, { error: { message: "rate limit" } }, { "retry-after": "7" })];
    const stream = open(client({ maxRetries: 0 }), base);
    await expect(drain(stream)).rejects.toMatchObject({ name: "GroqApiError", status: 429, retryAfterSeconds: 7 });
    await expect(stream.finalMessage()).rejects.toBeInstanceOf(GroqApiError);
  });

  it("a chunk that is not JSON is a malformed_response error", async () => {
    replies = [sse(chunk({ content: "a" }), "data: {not json\n\n", chunk({}, "stop"), "data: [DONE]\n\n")];
    await expect(drain(open(client(), base))).rejects.toMatchObject({ kind: "malformed_response" });
  });

  it("an error object inside the stream is an error", async () => {
    replies = [sse(chunk({ content: "a" }), `data: ${JSON.stringify({ error: { message: "model overloaded", code: 503 } })}\n\n`)];
    await expect(drain(open(client(), base))).rejects.toMatchObject({ kind: "http", message: expect.stringContaining("model overloaded") });
  });

  it("a connection that closes before [DONE] or a finish reason is a connection error, never a silent end", async () => {
    replies = [sse(chunk({ content: "The min" }))];
    const stream = open(client(), base);
    const events: any[] = [];
    await expect(
      (async () => {
        for await (const e of stream) events.push(e);
      })(),
    ).rejects.toMatchObject({ kind: "connection", message: expect.stringContaining("ended before it finished") });
    expect(events.some((e) => e.delta?.text === "The min")).toBe(true);
    await expect(stream.finalMessage()).rejects.toBeInstanceOf(GroqApiError);
  });

  it("a finish reason without [DONE] is accepted", async () => {
    replies = [sse(chunk({ content: "ok" }), chunk({}, "stop"))];
    expect((await open(client(), base).finalMessage()).content[0].text).toBe("ok");
  });

  it("abort() and an abort signal cancel the request to Groq and fail with an AbortError", async () => {
    replies = [(res) => {
      res.writeHead(200, sseHead);
      res.write(chunk({ content: "slow " }));
      // never ends
    }];
    const ac = new AbortController();
    const stream = open(client(), base, { signal: ac.signal });
    const got: any[] = [];
    await expect(
      (async () => {
        for await (const e of stream) {
          got.push(e);
          if (e.delta?.type === "text_delta") ac.abort();
        }
      })(),
    ).rejects.toMatchObject({ name: "AbortError", kind: "aborted" });
    await expect.poll(() => seen[0]?.closed).toBe(true);

    replies = [(res) => { res.writeHead(200, sseHead); res.write(chunk({ content: "x" })); }];
    seen = [];
    const second = open(client(), base);
    await expect((async () => { for await (const e of second) if (e.type === "content_block_delta") second.abort(); })()).rejects.toMatchObject({ kind: "aborted" });
    await expect.poll(() => seen[0]?.closed).toBe(true);
  });

  it("the timeout covers the whole stream", async () => {
    replies = [(res) => { res.writeHead(200, sseHead); res.write(chunk({ content: "x" })); }];
    await expect(drain(open(client({ timeoutMs: 80 }), base))).rejects.toMatchObject({ name: expect.stringMatching(/GroqTimeoutError|GroqApiError/), kind: expect.stringMatching(/timeout|connection/) });
  });

  it("create() still refuses stream:true and points at stream()", async () => {
    await expect((client().messages.create as any)({ ...base, stream: true })).rejects.toThrow(/messages\.stream/);
  });
});

describe("MarkerStripper", () => {
  const run = (pieces: string[], docs = 2) => {
    const s = new MarkerStripper(docs);
    return pieces.map((p) => s.push(p)).join("") + s.flush();
  };
  it("removes valid markers, keeps invalid ones, and holds only a possible marker start", () => {
    expect(run(["a [1]", " b [2, 1]. c"])).toBe("a b. c");
    expect(run(["a [", "7", "] b"])).toBe("a [7] b");
    expect(run(["see [note] ok [", "x"])).toBe("see [note] ok [x");
    expect(run(["end ["])).toBe("end [");
    const s = new MarkerStripper(2);
    expect(s.push("Hello ")).toBe("Hello"); // the trailing space waits: a marker may follow
    expect(s.push("world")).toBe(" world");
  });
  it("drops a leading <think> block, even split across chunks", () => {
    expect(run(["<thi", "nk>reasoning</thi", "nk>Answer [1]."])).toBe("Answer.");
    expect(run(["<b>not thinking</b>"])).toBe("<b>not thinking</b>");
  });
});
