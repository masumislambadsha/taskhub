import type Anthropic from "@anthropic-ai/sdk";

/**
 * An adapter that lets the AI features run against Groq's OpenAI-compatible chat API.
 *
 * It implements only `messages.create` of the Anthropic client (`Pick<Anthropic, "messages">`): it translates the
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

/** Error raised for anything that goes wrong talking to Groq. `status` is the HTTP status when there was one. */
export class GroqApiError extends Error {
  readonly status: number | undefined;
  readonly retryAfterSeconds: number | undefined;
  readonly kind: "http" | "timeout" | "connection" | "malformed_response";
  constructor(message: string, opts: { kind: GroqApiError["kind"]; status?: number; retryAfterSeconds?: number }) {
    super(message);
    this.name = opts.kind === "timeout" ? "GroqTimeoutError" : "GroqApiError";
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

/** Turns [n] markers into Anthropic-style citations. Only numbers of passages that were sent count. */
export function extractCitations(text: string, documentTitles: string[]): { text: string; citations: Array<Record<string, unknown>> } {
  const seen = new Set<number>();
  const cleaned = text
    // gpt-oss writes full-width brackets (【1】) as often as [1]; both count.
    .replace(/\s*[\[【［](\d+(?:\s*[,，]\s*\d+)*)[\]】］]/g, (whole, nums: string) => {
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

function retryAfterOf(res: Response): number | undefined {
  const h = res.headers.get("retry-after");
  if (!h) return undefined;
  const n = Number(h);
  if (Number.isFinite(n)) return n;
  const d = Date.parse(h);
  return Number.isNaN(d) ? undefined : Math.max(0, (d - Date.now()) / 1000);
}

/** The Anthropic client's `messages.create(params, options?)` over Groq. Only non-streaming calls are supported. */
export function createGroqClient(opts: GroqClientOptions = {}): Pick<Anthropic, "messages"> {
  const doFetch = opts.fetchImpl ?? fetch;
  const sleep = opts.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));

  async function post(body: AnyRecord, timeoutMs: number, maxRetries: number): Promise<{ res: Response; text: string }> {
    const apiKey = opts.apiKey ?? process.env.GROQ_API_KEY ?? "";
    const baseUrl = (opts.baseUrl ?? process.env.GROQ_BASE_URL ?? DEFAULT_GROQ_BASE_URL).replace(/\/+$/, "");
    for (let attempt = 0; ; attempt++) {
      let res: Response;
      let text: string;
      try {
        res = await doFetch(`${baseUrl}/chat/completions`, {
          method: "POST",
          headers: { "content-type": "application/json", authorization: `Bearer ${apiKey}` },
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(timeoutMs),
        });
        text = await res.text();
      } catch (err) {
        const name = err instanceof Error ? err.name : "";
        if (name === "TimeoutError" || name === "AbortError") throw new GroqApiError(`Groq request timed out after ${timeoutMs} ms`, { kind: "timeout" });
        throw new GroqApiError(`Groq connection error: ${err instanceof Error ? err.message : String(err)}`, { kind: "connection" });
      }
      if (res.ok) return { res, text };
      const retryAfter = retryAfterOf(res);
      const retryable = res.status === 429 || res.status >= 500;
      if (retryable && attempt < maxRetries) {
        await sleep(Math.min(retryAfter !== undefined ? retryAfter * 1000 : 1000 * 2 ** attempt, 30_000));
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
    if (params.stream === true) throw new GroqApiError("The Groq adapter does not support streaming", { kind: "malformed_response" });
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

  return { messages: { create } } as unknown as Pick<Anthropic, "messages">;
}
