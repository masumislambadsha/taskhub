import type Anthropic from "@anthropic-ai/sdk";

/**
 * An adapter that lets the AI features run against Groq's OpenAI-compatible chat API.
 *
 * It implements `messages.create` and `messages.stream` of the Anthropic client (`Pick<Anthropic, "messages">`): it translates the
 * Anthropic-style request the features build into a Groq request, and the answer back into the Anthropic shape the
 * features read. It exists to run the features against a real model on a free tier. It is NOT Claude, and some
 * Anthropic behaviour has no Groq equivalent (see docs/ai-evaluation-groq.md):
 * - `cache_control`, `output_config.effort` and `thinking` are ignored (prompt caching and effort do not exist here).
 * - Document citations are EMULATED: the passages are numbered in the prompt, the model is asked to write [n] after a
 *   claim, and those markers are turned into the `citations` structure the help bot reads. Claude's native citations
 *   are produced by the API itself and point at exact spans; these are only what the model wrote.
 */

export const DEFAULT_GROQ_BASE_URL = "https://api.groq.com/openai/v1";
export const DEFAULT_GROQ_VISION_MODEL = "qwen/qwen3.8-27b";
export const DEFAULT_GROQ_TIMEOUT_MS = 60_000;
export const DEFAULT_GROQ_MAX_RETRY_WAIT_MS = 8_000;

/** Error raised for anything that goes wrong talking to Groq. `status` is the HTTP status when there was one. */
export class GroqApiError extends Error {
  readonly status: number | undefined;
  readonly retryAfterSeconds: number | undefined;
  readonly kind: "http" | "timeout" | "connection" | "malformed_response" | "aborted";
  constructor(message: string, opts: { kind: GroqApiError["kind"]; status?: number; retryAfterSeconds?: number }) {
    super(message);
    this.name = opts.kind === "timeout" ? "GroqTimeoutError" : opts.kind === "aborted" ? "AbortError" : "GroqApiError";
    this.kind = opts.kind;
    this.status = opts.status;
    this.retryAfterSeconds = opts.retryAfterSeconds;
  }
}

export interface GroqClientOptions {
  /** Defaults to GROQ_API_KEY. Sent as `Authorization: Bearer <key>`. */
  apiKey?: string;
  /** Defaults to GROQ_BASE_URL, then Groq's own URL. */
  baseUrl?: string;
  /** Used when a request holds an image. Defaults to GROQ_VISION_MODEL, then qwen/qwen3.8-27b. */
  visionModel?: string;
  /** Per request, in ms. A request's own `timeout` option wins. Defaults to GROQ_TIMEOUT_MS, then 60 s. */
  timeoutMs?: number;
  /** Retries after a 429 or a 5xx, honouring Retry-After. A request's own `maxRetries` option wins. Defaults to GROQ_MAX_RETRIES, then 2. */
  maxRetries?: number;
  /**
   * How long one request may wait for its retries, all pauses together, in ms. When Groq asks for more (a used-up daily
   * limit asks for minutes or hours), the error comes at once and the caller goes on without the model: somebody is
   * waiting for the page. Defaults to GROQ_MAX_RETRY_WAIT_MS, then 8 s.
   */
  maxRetryWaitMs?: number;
  fetchImpl?: typeof fetch;
  /** Pause before a retry (injected by tests). */
  sleep?: (ms: number) => Promise<void>;
}

type AnyRecord = Record<string, unknown>;
interface OpenAiMessage {
  role: "system" | "user" | "assistant" | "tool";
  content?: string | Array<AnyRecord> | null;
  tool_calls?: Array<{ id: string; type: "function"; function: { name: string; arguments: string } }>;
  tool_call_id?: string;
}

const isRecord = (v: unknown): v is AnyRecord => typeof v === "object" && v !== null;
const asBlocks = (content: unknown): AnyRecord[] =>
  typeof content === "string" ? [{ type: "text", text: content }] : Array.isArray(content) ? content.filter(isRecord) : [];

function envNumber(name: string): number | undefined {
  const n = Number(process.env[name]);
  return Number.isFinite(n) && n >= 0 && process.env[name] !== undefined && process.env[name] !== "" ? n : undefined;
}

export const CITATION_INSTRUCTIONS = `The documents are numbered passages, [1] to [N]. After every sentence or claim that you take from a passage, write the number of that passage in square brackets, for example [2]. Use only numbers of passages that were given. Do not put a number on text that is not from a passage. If the passages do not answer the question, follow the earlier instruction about declining and write no numbers.`;

/** Everything the translation produces for one request. Exposed for tests. */
export interface TranslatedRequest {
  body: AnyRecord;
  model: string;
  hasImage: boolean;
  documentCount: number;
  documentTitles: string[];
}

function systemText(system: unknown): string {
  if (typeof system === "string") return system;
  return asBlocks(system)
    .flatMap((b) => (b.type === "text" && typeof b.text === "string" ? [b.text] : []))
    .join("\n\n");
}

/** Anthropic request -> Groq (OpenAI-compatible) request. */
export function translateRequest(params: AnyRecord, visionModel: string): TranslatedRequest {
  const messages: OpenAiMessage[] = [];
  const documentTitles: string[] = [];
  let hasImage = false;

  const schema = isRecord(params.output_config) && isRecord(params.output_config.format) && params.output_config.format.type === "json_schema" ? params.output_config.format.schema : undefined;

  for (const msg of Array.isArray(params.messages) ? (params.messages as AnyRecord[]) : []) {
    const blocks = asBlocks(msg.content);
    if (msg.role === "assistant") {
      const text = blocks.flatMap((b) => (b.type === "text" && typeof b.text === "string" ? [b.text] : [])).join("");
      const toolCalls = blocks
        .filter((b) => b.type === "tool_use")
        .map((b) => ({ id: String(b.id), type: "function" as const, function: { name: String(b.name), arguments: JSON.stringify(b.input ?? {}) } }));
      messages.push({ role: "assistant", content: text || null, ...(toolCalls.length ? { tool_calls: toolCalls } : {}) });
      continue;
    }
    // A user turn. Tool results become their own `tool` messages and must come before any new user text.
    for (const b of blocks.filter((x) => x.type === "tool_result")) {
      const inner = typeof b.content === "string" ? b.content : asBlocks(b.content).flatMap((c) => (typeof c.text === "string" ? [c.text] : [])).join("\n");
      messages.push({ role: "tool", tool_call_id: String(b.tool_use_id), content: inner });
    }
    const parts: AnyRecord[] = [];
    const passages: string[] = [];
    for (const b of blocks) {
      if (b.type === "text" && typeof b.text === "string") parts.push({ type: "text", text: b.text });
      else if (b.type === "image" && isRecord(b.source) && b.source.type === "base64") {
        hasImage = true;
        parts.push({ type: "image_url", image_url: { url: `data:${String(b.source.media_type)};base64,${String(b.source.data)}` } });
      } else if (b.type === "image" && isRecord(b.source) && b.source.type === "url") {
        hasImage = true;
        parts.push({ type: "image_url", image_url: { url: String(b.source.url) } });
      } else if (b.type === "document" && isRecord(b.source)) {
        const title = typeof b.title === "string" ? b.title : `Document ${documentTitles.length + 1}`;
        documentTitles.push(title);
        const data = typeof b.source.data === "string" ? b.source.data : "";
        passages.push(`[${documentTitles.length}] ${title}\n${data}`);
      }
    }
    if (passages.length) parts.unshift({ type: "text", text: `Documents:\n\n${passages.join("\n\n")}` });
    if (parts.length === 0) continue;
    // Text-only models want a plain string; only a request with an image uses the part list.
    const hasImagePart = parts.some((p) => p.type === "image_url");
    messages.push({ role: "user", content: hasImagePart ? parts : parts.map((p) => String(p.text)).join("\n\n") });
  }

  const system = [systemText(params.system)];
  if (documentTitles.length) system.push(CITATION_INSTRUCTIONS);
  if (schema) system.push(`Reply with one JSON object only, matching this JSON schema:\n${JSON.stringify(schema)}`);
  const head: OpenAiMessage[] = system.join("\n\n").trim() ? [{ role: "system", content: system.join("\n\n").trim() }] : [];

  const model = hasImage ? visionModel : String(params.model ?? "");
  const body: AnyRecord = { model, messages: [...head, ...messages] };
  if (typeof params.max_tokens === "number") body.max_completion_tokens = params.max_tokens;
  if (typeof params.temperature === "number") body.temperature = params.temperature;

  if (Array.isArray(params.tools) && params.tools.length) {
    body.tools = (params.tools as AnyRecord[]).map((t) => ({
      type: "function",
      function: { name: t.name, description: t.description ?? "", parameters: t.input_schema ?? { type: "object", properties: {} } },
    }));
    const choice = isRecord(params.tool_choice) ? params.tool_choice : undefined;
    if (choice?.type === "any") body.tool_choice = "required";
    else if (choice?.type === "none") body.tool_choice = "none";
    else if (choice?.type === "tool" && typeof choice.name === "string") body.tool_choice = { type: "function", function: { name: choice.name } };
    else if (choice) body.tool_choice = "auto";
    if (choice?.disable_parallel_tool_use === true) body.parallel_tool_calls = false;
  }
  if (schema) body.response_format = { type: "json_schema", json_schema: { name: "answer", schema, strict: false } };

  // Reasoning models spend completion tokens on thinking. gpt-oss takes low|medium|high, qwen3.x takes none|default.
  // The features' own effort setting is ignored; GROQ_REASONING_EFFORT overrides, otherwise the lowest.
  if (/gpt-oss/i.test(model)) body.reasoning_effort = process.env.GROQ_REASONING_EFFORT || "low";
  else if (/qwen3/i.test(model)) body.reasoning_effort = process.env.GROQ_QWEN_REASONING_EFFORT || "none";

  return { body, model, hasImage, documentCount: documentTitles.length, documentTitles };
}

/** Removes `<think>...</think>` text some models put in the answer. */
function stripThinking(text: string): string {
  return text.replace(/<think>[\s\S]*?<\/think>/g, "").trim();
}

/** A citation marker with the whitespace before it. gpt-oss writes full-width brackets (【1】) as often as [1]; both count. */
const MARKER_PATTERN = /\s*[\[【［](\d+(?:\s*[,，]\s*\d+)*)[\]】］]/g;

/** Turns [n] markers into Anthropic-style citations. Only numbers of passages that were sent count. */
export function extractCitations(text: string, documentTitles: string[]): { text: string; citations: Array<Record<string, unknown>> } {
  const seen = new Set<number>();
  const cleaned = text
    .replace(MARKER_PATTERN, (whole, nums: string) => {
      const valid = nums.split(/[,，]/).map((n) => Number(n.trim())).filter((n) => n >= 1 && n <= documentTitles.length);
      if (valid.length === 0) return whole;
      for (const n of valid) seen.add(n);
      return "";
    })
    .replace(/[ \t]+([.,;:!?])/g, "$1")
    .trim();
  const citations = [...seen].sort((a, b) => a - b).map((n) => ({ type: "char_location", document_index: n - 1, document_title: documentTitles[n - 1], cited_text: "", emulated: true }));
  return { text: cleaned, citations };
}

const STOP_REASONS: Record<string, string> = { stop: "end_turn", tool_calls: "tool_use", function_call: "tool_use", length: "max_tokens", content_filter: "refusal" };

/** Groq (OpenAI-compatible) answer -> Anthropic message. */
export function translateResponse(json: unknown, request: Pick<TranslatedRequest, "model" | "documentTitles">): AnyRecord {
  const choice = isRecord(json) && Array.isArray(json.choices) && isRecord(json.choices[0]) ? json.choices[0] : undefined;
  const message = choice && isRecord(choice.message) ? choice.message : undefined;
  if (!choice || !message) throw new GroqApiError("Groq answer has no choices", { kind: "malformed_response" });

  const content: AnyRecord[] = [];
  const raw = typeof message.content === "string" ? stripThinking(message.content) : "";
  if (raw) {
    if (request.documentTitles.length) {
      const { text, citations } = extractCitations(raw, request.documentTitles);
      content.push({ type: "text", text, ...(citations.length ? { citations } : {}) });
    } else content.push({ type: "text", text: raw });
  }
  for (const call of Array.isArray(message.tool_calls) ? message.tool_calls : []) {
    if (!isRecord(call) || !isRecord(call.function)) continue;
    let input: unknown = {};
    const args = call.function.arguments;
    if (typeof args === "string" && args.trim()) {
      try {
        input = JSON.parse(args);
      } catch {
        throw new GroqApiError("Groq tool call arguments are not valid JSON", { kind: "malformed_response" });
      }
    } else if (isRecord(args)) input = args;
    content.push({ type: "tool_use", id: String(call.id ?? `call_${content.length}`), name: String(call.function.name), input });
  }

  const usage = isRecord(json) && isRecord(json.usage) ? json.usage : {};
  const prompt = Number(usage.prompt_tokens) || 0;
  const details = isRecord(usage.prompt_tokens_details) ? usage.prompt_tokens_details : {};
  const cached = Number(details.cached_tokens) || 0;
  const finish = typeof choice.finish_reason === "string" ? choice.finish_reason : "stop";
  const hasTool = content.some((b) => b.type === "tool_use");
  return {
    id: isRecord(json) && typeof json.id === "string" ? json.id : "groq",
    type: "message",
    role: "assistant",
    model: isRecord(json) && typeof json.model === "string" ? json.model : request.model,
    content,
    stop_reason: hasTool && finish === "stop" ? "tool_use" : (STOP_REASONS[finish] ?? "end_turn"),
    stop_sequence: null,
    usage: { input_tokens: Math.max(0, prompt - cached), output_tokens: Number(usage.completion_tokens) || 0, cache_creation_input_tokens: 0, cache_read_input_tokens: cached },
  };
}

/**
 * Removes citation markers (and a leading `<think>` block) from text that arrives in pieces, so the text shown while
 * streaming has no "[2]" in it. A marker can be split across chunks ("[" then "2]"), so a possible start of a marker
 * (trailing whitespace, or an open bracket with digits) is held back until the next chunk decides. The numbers are NOT
 * resolved here: the citations are resolved once, from the whole text, after the stream ends (`translateResponse`).
 */
export class MarkerStripper {
  private buf = "";
  private started = false;
  constructor(private readonly documentCount: number) {}

  push(chunk: string): string {
    this.buf += chunk;
    if (!this.started) {
      const head = this.buf.trimStart();
      if (head.startsWith("<think>")) {
        const end = head.indexOf("</think>");
        if (end === -1) return "";
        this.buf = head.slice(end + "</think>".length);
      } else if (head.length < "<think>".length && "<think>".startsWith(head)) return "";
      this.started = true;
    }
    return this.drain(false);
  }

  flush(): string {
    if (!this.started) {
      this.started = true;
      this.buf = this.buf.replace(/^\s*<think>[\s\S]*?<\/think>/, "");
    }
    return this.drain(true);
  }

  private drain(final: boolean): string {
    this.buf = this.buf.replace(MARKER_PATTERN, (whole, nums: string) => {
      const valid = nums.split(/[,，]/).map((n) => Number(n.trim())).filter((n) => n >= 1 && n <= this.documentCount);
      return valid.length === 0 ? whole : "";
    });
    let cut = this.buf.length;
    if (!final) {
      const tail = /\s*(?:[\[【［][\d\s,，]*)?$/.exec(this.buf);
      if (tail) cut = tail.index;
    }
    const out = this.buf.slice(0, cut);
    this.buf = this.buf.slice(cut);
    return out;
  }
}

/** The events `messages.stream` yields: the subset of Anthropic's raw stream events that the features read. */
export type GroqStreamEvent = Record<string, unknown> & { type: string };

export interface GroqMessageStream extends AsyncIterable<GroqStreamEvent> {
  /** The same Anthropic-shaped message `messages.create` returns for this request (the text is resolved once, at the end). */
  finalMessage(): Promise<AnyRecord>;
  /** Cancels the request to Groq. Iteration and `finalMessage()` then fail. */
  abort(): void;
  readonly controller: AbortController;
}

interface ToolAcc {
  id: string;
  name: string;
  args: string;
  index: number;
}

/** Reads an OpenAI-style SSE body and yields the parsed `data:` payloads. Throws on a malformed chunk or when the body ends before `[DONE]` or a finish reason. */
async function* readSse(body: ReadableStream<Uint8Array>, state: { finished: boolean }): AsyncGenerator<AnyRecord> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buf = "";
  let sawDone = false;
  try {
    while (!sawDone) {
      let chunk: ReadableStreamReadResult<Uint8Array>;
      try {
        chunk = await reader.read();
      } catch (err) {
        throw err instanceof GroqApiError ? err : new GroqApiError(`Groq stream was cut: ${err instanceof Error ? err.message : String(err)}`, { kind: "connection" });
      }
      buf += decoder.decode(chunk.value, { stream: !chunk.done });
      const events = buf.split(/\r?\n\r?\n/);
      buf = chunk.done ? "" : (events.pop() ?? "");
      if (chunk.done && events.length && events[events.length - 1] === "") events.pop();
      for (const raw of events) {
        const data = raw
          .split(/\r?\n/)
          .filter((l) => l.startsWith("data:"))
          .map((l) => l.slice(5).replace(/^ /, ""))
          .join("\n");
        if (!data) continue; // a comment or keep-alive
        if (data.trim() === "[DONE]") {
          sawDone = true;
          break;
        }
        let parsed: unknown;
        try {
          parsed = JSON.parse(data);
        } catch {
          throw new GroqApiError("Groq stream sent a chunk that is not valid JSON", { kind: "malformed_response" });
        }
        if (!isRecord(parsed)) throw new GroqApiError("Groq stream sent a chunk that is not an object", { kind: "malformed_response" });
        if (isRecord(parsed.error)) {
          throw new GroqApiError(`Groq stream error: ${String(parsed.error.message ?? "unknown").slice(0, 300)}`, { kind: "http", status: Number(parsed.error.code) || undefined });
        }
        yield parsed;
      }
      if (chunk.done) break;
    }
  } finally {
    reader.cancel().catch(() => {});
  }
  if (!sawDone && !state.finished) throw new GroqApiError("Groq stream ended before it finished", { kind: "connection" });
}

function retryAfterOf(res: Response): number | undefined {
  const h = res.headers.get("retry-after");
  if (!h) return undefined;
  const n = Number(h);
  if (Number.isFinite(n)) return n;
  const d = Date.parse(h);
  return Number.isNaN(d) ? undefined : Math.max(0, (d - Date.now()) / 1000);
}

/** The Anthropic client's `messages.create(params, options?)` and `messages.stream(params, options?)` over Groq. `create` does not take `stream: true`; use `stream`. */
export function createGroqClient(opts: GroqClientOptions = {}): Pick<Anthropic, "messages"> {
  const doFetch = opts.fetchImpl ?? fetch;
  const sleep = opts.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));

  async function post(body: AnyRecord, timeoutMs: number, maxRetries: number, opts2: { signal?: AbortSignal; stream?: boolean } = {}): Promise<{ res: Response; text: string }> {
    const apiKey = opts.apiKey ?? process.env.GROQ_API_KEY ?? "";
    const baseUrl = (opts.baseUrl ?? process.env.GROQ_BASE_URL ?? DEFAULT_GROQ_BASE_URL).replace(/\/+$/, "");
    let mayWaitMs = opts.maxRetryWaitMs ?? envNumber("GROQ_MAX_RETRY_WAIT_MS") ?? DEFAULT_GROQ_MAX_RETRY_WAIT_MS;
    for (let attempt = 0; ; attempt++) {
      let res: Response;
      let text: string;
      try {
        res = await doFetch(`${baseUrl}/chat/completions`, {
          method: "POST",
          headers: { "content-type": "application/json", authorization: `Bearer ${apiKey}` },
          body: JSON.stringify(body),
          signal: opts2.signal ? AbortSignal.any([opts2.signal, AbortSignal.timeout(timeoutMs)]) : AbortSignal.timeout(timeoutMs),
        });
        // A streamed answer is read by the caller, only an error body is read here.
        text = opts2.stream && res.ok ? "" : await res.text();
      } catch (err) {
        const name = err instanceof Error ? err.name : "";
        if (opts2.signal?.aborted) throw new GroqApiError("Groq request was aborted", { kind: "aborted" });
        if (name === "TimeoutError" || name === "AbortError") throw new GroqApiError(`Groq request timed out after ${timeoutMs} ms`, { kind: "timeout" });
        throw new GroqApiError(`Groq connection error: ${err instanceof Error ? err.message : String(err)}`, { kind: "connection" });
      }
      if (res.ok) return { res, text };
      const retryAfter = retryAfterOf(res);
      const retryable = res.status === 429 || res.status >= 500;
      const pauseMs = retryAfter !== undefined ? retryAfter * 1000 : 1000 * 2 ** attempt;
      if (retryable && attempt < maxRetries && pauseMs <= mayWaitMs) {
        mayWaitMs -= pauseMs;
        await sleep(pauseMs);
        continue;
      }
      let detail = text.slice(0, 300);
      try {
        const j = JSON.parse(text) as { error?: { message?: string } };
        if (j.error?.message) detail = j.error.message.slice(0, 300);
      } catch {
        // not JSON: keep the raw start
      }
      throw new GroqApiError(`Groq API ${res.status}: ${detail}${retryAfter !== undefined ? ` (retry after ${retryAfter}s)` : ""}`, { kind: "http", status: res.status, retryAfterSeconds: retryAfter });
    }
  }

  async function create(params: AnyRecord, options?: { timeout?: number; maxRetries?: number }): Promise<unknown> {
    if (params.stream === true) throw new GroqApiError("Use messages.stream() for streaming", { kind: "malformed_response" });
    const visionModel = opts.visionModel ?? process.env.GROQ_VISION_MODEL ?? DEFAULT_GROQ_VISION_MODEL;
    const translated = translateRequest(params, visionModel);
    const timeoutMs = options?.timeout ?? opts.timeoutMs ?? envNumber("GROQ_TIMEOUT_MS") ?? DEFAULT_GROQ_TIMEOUT_MS;
    const maxRetries = options?.maxRetries ?? opts.maxRetries ?? envNumber("GROQ_MAX_RETRIES") ?? 2;

    let result: { res: Response; text: string };
    try {
      result = await post(translated.body, timeoutMs, maxRetries);
    } catch (err) {
      // Some models reject json_schema. Retry once asking for plain JSON (the schema is already in the prompt).
      if (err instanceof GroqApiError && err.status === 400 && translated.body.response_format && /response_format|json_schema|structured/i.test(err.message)) {
        const { response_format: _dropped, ...rest } = translated.body;
        void _dropped;
        result = await post({ ...rest, response_format: { type: "json_object" } }, timeoutMs, maxRetries);
      } else throw err;
    }
    let json: unknown;
    try {
      json = JSON.parse(result.text);
    } catch {
      throw new GroqApiError("Groq answer is not valid JSON", { kind: "malformed_response" });
    }
    return translateResponse(json, translated);
  }


  /** Streams a request: yields Anthropic-style raw events while Groq's chunks arrive; `finalMessage()` is the same message `create` would return. */
  function stream(params: AnyRecord, options?: { timeout?: number; maxRetries?: number; signal?: AbortSignal }): GroqMessageStream {
    const visionModel = opts.visionModel ?? process.env.GROQ_VISION_MODEL ?? DEFAULT_GROQ_VISION_MODEL;
    const translated = translateRequest(params, visionModel);
    const timeoutMs = options?.timeout ?? opts.timeoutMs ?? envNumber("GROQ_TIMEOUT_MS") ?? DEFAULT_GROQ_TIMEOUT_MS;
    const maxRetries = options?.maxRetries ?? opts.maxRetries ?? envNumber("GROQ_MAX_RETRIES") ?? 2;
    const controller = new AbortController();
    if (options?.signal) {
      if (options.signal.aborted) controller.abort();
      else options.signal.addEventListener("abort", () => controller.abort(), { once: true });
    }
    const body = { ...translated.body, stream: true, stream_options: { include_usage: true } };

    let resolveFinal!: (m: AnyRecord) => void;
    let rejectFinal!: (e: unknown) => void;
    const finalPromise = new Promise<AnyRecord>((res, rej) => {
      resolveFinal = res;
      rejectFinal = rej;
    });
    finalPromise.catch(() => {}); // a caller that only iterates must not cause an unhandled rejection

    async function* run(): AsyncGenerator<GroqStreamEvent> {
      try {
        const { res } = await post(body, timeoutMs, maxRetries, { signal: controller.signal, stream: true });
        if (!res.body) throw new GroqApiError("Groq stream has no body", { kind: "malformed_response" });
        const state = { finished: false };
        const stripper = translated.documentTitles.length ? new MarkerStripper(translated.documentTitles.length) : undefined;
        let raw = "";
        let finish = "stop";
        let usage: unknown;
        let id = "groq";
        let model = translated.model;
        let textOpen = false;
        let nextIndex = 0;
        let textIndex = 0;
        const tools = new Map<number, ToolAcc>();
        yield { type: "message_start", message: { id, type: "message", role: "assistant", model, content: [], usage: { input_tokens: 0, output_tokens: 0 } } };

        const textDelta = function* (text: string): Generator<GroqStreamEvent> {
          if (!text) return;
          if (!textOpen) {
            textOpen = true;
            textIndex = nextIndex++;
            yield { type: "content_block_start", index: textIndex, content_block: { type: "text", text: "" } };
          }
          yield { type: "content_block_delta", index: textIndex, delta: { type: "text_delta", text } };
        };

        for await (const chunk of readSse(res.body, state)) {
          if (typeof chunk.id === "string") id = chunk.id;
          if (typeof chunk.model === "string") model = chunk.model;
          if (isRecord(chunk.usage)) usage = chunk.usage;
          else if (isRecord(chunk.x_groq) && isRecord(chunk.x_groq.usage)) usage = chunk.x_groq.usage;
          const choice = Array.isArray(chunk.choices) && isRecord(chunk.choices[0]) ? chunk.choices[0] : undefined;
          if (!choice) continue;
          if (typeof choice.finish_reason === "string") {
            finish = choice.finish_reason;
            state.finished = true;
          }
          const delta = isRecord(choice.delta) ? choice.delta : {};
          if (typeof delta.content === "string" && delta.content) {
            raw += delta.content;
            yield* textDelta(stripper ? stripper.push(delta.content) : delta.content);
          }
          for (const call of Array.isArray(delta.tool_calls) ? delta.tool_calls : []) {
            if (!isRecord(call)) continue;
            const i = Number(call.index) || 0;
            let acc = tools.get(i);
            const fn = isRecord(call.function) ? call.function : {};
            if (!acc) {
              acc = { id: String(call.id ?? `call_${i}`), name: String(fn.name ?? ""), args: "", index: nextIndex++ };
              tools.set(i, acc);
              yield { type: "content_block_start", index: acc.index, content_block: { type: "tool_use", id: acc.id, name: acc.name, input: {} } };
            }
            if (typeof fn.arguments === "string" && fn.arguments) {
              acc.args += fn.arguments;
              yield { type: "content_block_delta", index: acc.index, delta: { type: "input_json_delta", partial_json: fn.arguments } };
            }
          }
        }
        if (stripper) yield* textDelta(stripper.flush());

        // The final message is built from the whole text, exactly as a non-streaming answer is.
        const message = translateResponse(
          {
            id,
            model,
            choices: [
              {
                message: {
                  content: raw,
                  tool_calls: [...tools.values()].map((t) => ({ id: t.id, type: "function", function: { name: t.name, arguments: t.args } })),
                },
                finish_reason: finish,
              },
            ],
            usage,
          },
          translated,
        );
        // Emulated citations are resolved now, from the markers in the whole text, and sent as citations_delta events.
        const block = (message.content as AnyRecord[]).find((b) => b.type === "text");
        if (textOpen && block && Array.isArray(block.citations)) {
          for (const citation of block.citations) yield { type: "content_block_delta", index: textIndex, delta: { type: "citations_delta", citation } };
        }
        if (textOpen) yield { type: "content_block_stop", index: textIndex };
        for (const t of tools.values()) yield { type: "content_block_stop", index: t.index };
        yield { type: "message_delta", delta: { stop_reason: message.stop_reason, stop_sequence: null }, usage: message.usage };
        yield { type: "message_stop" };
        resolveFinal(message);
      } catch (err) {
        const e = controller.signal.aborted && !(err instanceof GroqApiError && err.kind === "aborted") ? new GroqApiError("Groq request was aborted", { kind: "aborted" }) : err;
        rejectFinal(e);
        throw e;
      }
    }

    let iterator: AsyncGenerator<GroqStreamEvent> | undefined;
    const iterate = () => (iterator ??= run());
    return {
      controller,
      abort: () => controller.abort(),
      [Symbol.asyncIterator]: () => iterate(),
      async finalMessage() {
        // Not iterated by the caller: read the whole stream here. If the caller iterates, it must finish before asking.
        if (!iterator) for await (const _event of iterate()) void _event;
        return finalPromise;
      },
    };
  }

  return { messages: { create, stream } } as unknown as Pick<Anthropic, "messages">;
}
