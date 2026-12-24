// @vitest-environment node
/* eslint-disable @typescript-eslint/no-explicit-any -- the fake server and the adapter output are loosely typed JSON */
import http from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { aiEnabled, aiProvider, defaultAiClient } from "../client";
import { createGroqClient, extractCitations, GroqApiError, translateRequest } from "./groq";

interface Seen {
  headers: http.IncomingHttpHeaders;
  body: Record<string, any>;
}
let server: http.Server;
let baseUrl = "";
let seen: Seen[] = [];
/** Each request takes the next scripted reply; the last one repeats. */
let replies: Array<(res: http.ServerResponse) => void> = [];

const json = (status: number, body: unknown, headers: Record<string, string> = {}) => (res: http.ServerResponse) => {
  res.writeHead(status, { "content-type": "application/json", ...headers });
  res.end(typeof body === "string" ? body : JSON.stringify(body));
};
const chat = (message: Record<string, unknown>, finish = "stop", usage: Record<string, unknown> = { prompt_tokens: 100, completion_tokens: 20 }) =>
  json(200, { id: "chatcmpl-1", model: "m", choices: [{ index: 0, message: { role: "assistant", ...message }, finish_reason: finish }], usage });

beforeAll(async () => {
  server = http.createServer((req, res) => {
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      seen.push({ headers: req.headers, body: raw ? JSON.parse(raw) : {} });
      const reply = replies[Math.min(seen.length - 1, replies.length - 1)];
      reply(res);
    });
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}/openai/v1`;
});
afterAll(() => new Promise<void>((r) => server.close(() => r())));
beforeEach(() => {
  seen = [];
  replies = [];
});

const client = (over: Parameters<typeof createGroqClient>[0] = {}) => createGroqClient({ apiKey: "k-test", baseUrl, sleep: async () => {}, ...over });
const create = (c: ReturnType<typeof createGroqClient>, params: Record<string, unknown>, options?: Record<string, unknown>) =>
  (c.messages.create as (p: unknown, o?: unknown) => Promise<any>)(params, options);

describe("groq adapter: request translation", () => {
  it("sends system text, a string user message, max tokens and the bearer header; ignores cache_control and effort", async () => {
    replies = [chat({ content: "hello" })];
    const out = await create(client(), {
      model: "openai/gpt-oss-120b",
      max_tokens: 321,
      output_config: { effort: "low" },
      thinking: { type: "enabled" },
      system: [{ type: "text", text: "Be brief.", cache_control: { type: "ephemeral" } }],
      messages: [{ role: "user", content: [{ type: "text", text: "Hi" }] }],
    });
    expect(seen[0].headers.authorization).toBe("Bearer k-test");
    expect(seen[0].body.model).toBe("openai/gpt-oss-120b");
    expect(seen[0].body.max_completion_tokens).toBe(321);
    expect(seen[0].body.messages).toEqual([
      { role: "system", content: "Be brief." },
      { role: "user", content: "Hi" },
    ]);
    expect(JSON.stringify(seen[0].body)).not.toContain("cache_control");
    expect(out.content).toEqual([{ type: "text", text: "hello" }]);
    expect(out.stop_reason).toBe("end_turn");
    expect(out.usage).toMatchObject({ input_tokens: 100, output_tokens: 20, cache_read_input_tokens: 0 });
  });

  it("uses the vision model and image_url data URLs when an image block is present, the text model otherwise", async () => {
    replies = [chat({ content: "{}" })];
    await create(client({ visionModel: "vision-x" }), {
      model: "text-y",
      max_tokens: 100,
      messages: [{ role: "user", content: [{ type: "image", source: { type: "base64", media_type: "image/jpeg", data: "QUJD" } }, { type: "text", text: "what is this" }] }],
    });
    expect(seen[0].body.model).toBe("vision-x");
    expect(seen[0].body.messages[0].content).toEqual([
      { type: "image_url", image_url: { url: "data:image/jpeg;base64,QUJD" } },
      { type: "text", text: "what is this" },
    ]);
    await create(client({ visionModel: "vision-x" }), { model: "text-y", max_tokens: 10, messages: [{ role: "user", content: "plain" }] });
    expect(seen[1].body.model).toBe("text-y");
    expect(seen[1].body.messages[0].content).toBe("plain");
  });

  it("turns output_config.format into response_format and puts the schema in the prompt", async () => {
    replies = [chat({ content: '{"a":1}' })];
    const schema = { type: "object", properties: { a: { type: "integer" } } };
    await create(client(), { model: "m", max_tokens: 50, output_config: { format: { type: "json_schema", schema } }, messages: [{ role: "user", content: "x" }] });
    expect(seen[0].body.response_format).toEqual({ type: "json_schema", json_schema: { name: "answer", schema, strict: false } });
    expect(seen[0].body.messages[0].content).toContain(JSON.stringify(schema));
  });

  it("falls back to json_object once when the model rejects json_schema", async () => {
    replies = [json(400, { error: { message: "response_format json_schema is not supported by this model" } }), chat({ content: '{"ok":true}' })];
    const out = await create(client(), { model: "m", max_tokens: 50, output_config: { format: { type: "json_schema", schema: { type: "object" } } }, messages: [{ role: "user", content: "x" }] });
    expect(seen).toHaveLength(2);
    expect(seen[1].body.response_format).toEqual({ type: "json_object" });
    expect(out.content[0].text).toBe('{"ok":true}');
  });

  it("maps tools, tool_choice and a tool round trip (tool_use out, tool_result in)", async () => {
    replies = [chat({ content: null, tool_calls: [{ id: "call_1", type: "function", function: { name: "get_my_withdrawals", arguments: "{}" } }] }, "tool_calls"), chat({ content: "done" })];
    const tools = [{ name: "get_my_withdrawals", description: "d", strict: true, input_schema: { type: "object", properties: {}, required: [] } }];
    const c = client();
    const first = await create(c, { model: "m", max_tokens: 50, tools, tool_choice: { type: "auto", disable_parallel_tool_use: true }, messages: [{ role: "user", content: "status?" }] });
    expect(seen[0].body.tools).toEqual([{ type: "function", function: { name: "get_my_withdrawals", description: "d", parameters: tools[0].input_schema } }]);
    expect(seen[0].body.tool_choice).toBe("auto");
    expect(seen[0].body.parallel_tool_calls).toBe(false);
    expect(first.stop_reason).toBe("tool_use");
    expect(first.content).toEqual([{ type: "tool_use", id: "call_1", name: "get_my_withdrawals", input: {} }]);

    await create(c, {
      model: "m",
      max_tokens: 50,
      tools,
      messages: [
        { role: "user", content: "status?" },
        { role: "assistant", content: first.content },
        { role: "user", content: [{ type: "tool_result", tool_use_id: "call_1", content: "[]" }] },
      ],
    });
    const sent = seen[1].body.messages;
    expect(sent[1]).toEqual({ role: "assistant", content: null, tool_calls: [{ id: "call_1", type: "function", function: { name: "get_my_withdrawals", arguments: "{}" } }] });
    expect(sent[2]).toEqual({ role: "tool", tool_call_id: "call_1", content: "[]" });
  });

  it("forced tool choice and 'any' map to the OpenAI forms", () => {
    const base = { model: "m", max_tokens: 5, tools: [{ name: "t", input_schema: { type: "object" } }], messages: [{ role: "user", content: "x" }] };
    expect(translateRequest({ ...base, tool_choice: { type: "tool", name: "t" } }, "v").body.tool_choice).toEqual({ type: "function", function: { name: "t" } });
    expect(translateRequest({ ...base, tool_choice: { type: "any" } }, "v").body.tool_choice).toBe("required");
  });

  it("sets a low reasoning effort for gpt-oss and none for qwen3, regardless of the feature's effort", () => {
    const p = { max_tokens: 5, output_config: { effort: "high" }, messages: [{ role: "user", content: "x" }] };
    expect(translateRequest({ ...p, model: "openai/gpt-oss-20b" }, "v").body.reasoning_effort).toBe("low");
    expect(translateRequest({ ...p, model: "qwen/qwen3.8-27b" }, "v").body.reasoning_effort).toBe("none");
    expect(translateRequest({ ...p, model: "other/model" }, "v").body.reasoning_effort).toBeUndefined();
  });
});

describe("groq adapter: document citations are emulated", () => {
  const docs = [
    { type: "document", source: { type: "text", media_type: "text/plain", data: "Minimum withdrawal is 500 coins." }, title: "Withdrawals: Limits", citations: { enabled: true } },
    { type: "document", source: { type: "text", media_type: "text/plain", data: "Coins cost 1 cent." }, title: "Coins: Prices", citations: { enabled: true } },
  ];
  it("numbers the passages, asks for [n] markers, and converts markers to citations (invalid numbers are left alone)", async () => {
    replies = [chat({ content: "The minimum is 500 coins [1]. Coins cost 1 cent [2, 1] [9]." })];
    const out = await create(client(), { model: "m", max_tokens: 100, system: "S", messages: [{ role: "user", content: [...docs, { type: "text", text: "Question" }] }] });
    const user = seen[0].body.messages[1].content as string;
    expect(user).toContain("[1] Withdrawals: Limits\nMinimum withdrawal is 500 coins.");
    expect(user).toContain("[2] Coins: Prices");
    expect(user.endsWith("Question")).toBe(true);
    expect(seen[0].body.messages[0].content).toContain("write the number of that passage in square brackets");
    expect(out.content).toHaveLength(1);
    expect(out.content[0].text).toBe("The minimum is 500 coins. Coins cost 1 cent [9].");
    expect(out.content[0].citations.map((c: any) => c.document_index)).toEqual([0, 1]);
    expect(out.content[0].citations[0]).toMatchObject({ type: "char_location", emulated: true, document_title: "Withdrawals: Limits" });
  });
  it("accepts full-width brackets, which gpt-oss writes", () => {
    const r = extractCitations("The minimum is 200 coins【1】【2】. Daily limit 3［2］.", ["a", "b"]);
    expect(r.text).toBe("The minimum is 200 coins. Daily limit 3.");
    expect(r.citations.map((c) => c.document_index)).toEqual([0, 1]);
  });
  it("a decline carries no citations; a request without documents is never touched", () => {
    expect(extractCitations("NO_ANSWER", ["a"])).toEqual({ text: "NO_ANSWER", citations: [] });
    const r = translateRequest({ model: "m", max_tokens: 5, system: "S", messages: [{ role: "user", content: "see [1]" }] }, "v");
    expect(r.documentCount).toBe(0);
    expect((r.body.messages as any[])[0].content).toBe("S");
  });
});

describe("groq adapter: errors", () => {
  it("a 429 with Retry-After is retried after that delay, then succeeds", async () => {
    const sleeps: number[] = [];
    replies = [json(429, { error: { message: "rate limit" } }, { "retry-after": "7" }), chat({ content: "ok" })];
    const out = await create(client({ sleep: async (ms) => void sleeps.push(ms) }), { model: "m", max_tokens: 5, messages: [{ role: "user", content: "x" }] });
    expect(sleeps).toEqual([7000]);
    expect(seen).toHaveLength(2);
    expect(out.content[0].text).toBe("ok");
  });

  it("a used-up daily limit is an error at once: nobody waits minutes for a retry", async () => {
    const sleeps: number[] = [];
    replies = [json(429, { error: { message: "Rate limit reached on requests per day (RPD): Limit 100, Used 100" } }, { "retry-after": "864" })];
    const params = { model: "m", max_tokens: 5, messages: [{ role: "user", content: "x" }] };
    const err = await create(client({ sleep: async (ms) => void sleeps.push(ms) }), params).catch((e) => e);
    expect(err).toMatchObject({ status: 429, retryAfterSeconds: 864, kind: "http" });
    expect(sleeps).toEqual([]);
    expect(seen).toHaveLength(1);
  });

  it.each([
    { name: "8 s when nothing is set", maxRetryWaitMs: undefined, pauses: [5000] },
    { name: "a limit that was set", maxRetryWaitMs: 10_000, pauses: [5000, 5000] },
  ])("the pauses of one request together stay within the limit: $name", async ({ maxRetryWaitMs, pauses }) => {
    const sleeps: number[] = [];
    replies = [1, 2, 3].map(() => json(429, { error: { message: "rate limit" } }, { "retry-after": "5" }));
    const slow = client({ sleep: async (ms) => void sleeps.push(ms), maxRetryWaitMs, maxRetries: 5 });
    await expect(create(slow, { model: "m", max_tokens: 5, messages: [{ role: "user", content: "x" }] })).rejects.toMatchObject({ status: 429, retryAfterSeconds: 5 });
    expect(sleeps).toEqual(pauses);
    expect(seen).toHaveLength(pauses.length + 1);
  });

  it("a 429 that keeps coming becomes an error carrying status and retryAfterSeconds (no retries when maxRetries is 0)", async () => {
    replies = [json(429, { error: { message: "Rate limit reached" } }, { "retry-after": "12" })];
    const err = await create(client(), { model: "m", max_tokens: 5, messages: [{ role: "user", content: "x" }] }, { maxRetries: 0 }).catch((e) => e);
    expect(err).toBeInstanceOf(GroqApiError);
    expect(err).toMatchObject({ status: 429, retryAfterSeconds: 12, kind: "http" });
    expect(err.message).toContain("Rate limit reached");
    expect(seen).toHaveLength(1);
  });

  it("a 400 is not retried and keeps the provider's message", async () => {
    replies = [json(400, { error: { message: "bad things" } })];
    const err = await create(client(), { model: "m", max_tokens: 5, messages: [{ role: "user", content: "x" }] }).catch((e) => e);
    expect(err).toMatchObject({ status: 400, kind: "http" });
    expect(err.message).toContain("bad things");
    expect(seen).toHaveLength(1);
  });

  it("a request that takes longer than the timeout option fails as a timeout", async () => {
    replies = [() => {}]; // never answers
    const err = await create(client(), { model: "m", max_tokens: 5, messages: [{ role: "user", content: "x" }] }, { timeout: 150, maxRetries: 0 }).catch((e) => e);
    expect(err).toBeInstanceOf(GroqApiError);
    expect(err).toMatchObject({ kind: "timeout", name: "GroqTimeoutError" });
  });

  it("an unreachable server is a connection error", async () => {
    const err = await create(createGroqClient({ apiKey: "k", baseUrl: "http://127.0.0.1:1/v1", maxRetries: 0 }), { model: "m", max_tokens: 5, messages: [{ role: "user", content: "x" }] }).catch((e) => e);
    expect(err).toMatchObject({ kind: "connection" });
  });

  it("a body that is not JSON, or has no choices, is a malformed_response error", async () => {
    replies = [json(200, "<html>oops</html>")];
    expect(await create(client(), { model: "m", max_tokens: 5, messages: [{ role: "user", content: "x" }] }).catch((e) => e)).toMatchObject({ kind: "malformed_response" });
    replies = [json(200, { id: "x", choices: [] })];
    expect(await create(client(), { model: "m", max_tokens: 5, messages: [{ role: "user", content: "x" }] }).catch((e) => e)).toMatchObject({ kind: "malformed_response" });
  });

  it("malformed JSON written by the model is passed through as text (the feature's own parser decides), and tool arguments that are not JSON are an error", async () => {
    replies = [chat({ content: '{"verdict": "pass", ' })];
    const out = await create(client(), { model: "m", max_tokens: 5, messages: [{ role: "user", content: "x" }] });
    expect(out.content[0].text).toBe('{"verdict": "pass",');
    expect(out.stop_reason).toBe("end_turn");
    replies = [chat({ content: null, tool_calls: [{ id: "c", type: "function", function: { name: "t", arguments: "{nope" } }] }, "tool_calls")];
    expect(await create(client(), { model: "m", max_tokens: 5, messages: [{ role: "user", content: "x" }] }).catch((e) => e)).toMatchObject({ kind: "malformed_response" });
  });

  it("maps finish reasons and cached tokens, and strips <think> text", async () => {
    replies = [chat({ content: "<think>hmm</think>cut off" }, "length", { prompt_tokens: 100, completion_tokens: 600, prompt_tokens_details: { cached_tokens: 40 } })];
    const out = await create(client(), { model: "m", max_tokens: 5, messages: [{ role: "user", content: "x" }] });
    expect(out.stop_reason).toBe("max_tokens");
    expect(out.content[0].text).toBe("cut off");
    expect(out.usage).toMatchObject({ input_tokens: 60, output_tokens: 600, cache_read_input_tokens: 40 });
  });
});

describe("client selection", () => {
  const saved = { ...process.env };
  afterEach(() => {
    process.env = { ...saved };
  });
  it("defaults to Anthropic and needs the provider's own key", () => {
    delete process.env.AI_PROVIDER;
    process.env.AI_MODEL = "m";
    delete process.env.ANTHROPIC_API_KEY;
    process.env.GROQ_API_KEY = "g";
    expect(aiProvider()).toBe("anthropic");
    expect(aiEnabled()).toBe(false);
    expect(defaultAiClient()).toBeNull();
    process.env.ANTHROPIC_API_KEY = "a";
    expect(aiEnabled()).toBe(true);
    expect(defaultAiClient()).not.toBeNull();
  });
  it("AI_PROVIDER=groq is on only with AI_MODEL and GROQ_API_KEY", () => {
    process.env.AI_PROVIDER = "groq";
    process.env.AI_MODEL = "m";
    delete process.env.GROQ_API_KEY;
    process.env.ANTHROPIC_API_KEY = "a";
    expect(aiEnabled()).toBe(false);
    expect(defaultAiClient()).toBeNull();
    process.env.GROQ_API_KEY = "g";
    expect(aiEnabled()).toBe(true);
    expect(defaultAiClient()).not.toBeNull();
    delete process.env.AI_MODEL;
    expect(aiEnabled()).toBe(false);
  });
});
