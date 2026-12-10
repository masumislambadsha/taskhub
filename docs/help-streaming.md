# Streaming the help answer

`POST /api/v1/help/stream` answers the same question as `POST /api/v1/help/ask`, but as Server-Sent Events, so the chat on `/help` shows the answer while it is written. `/api/v1/help/ask` is unchanged and is also the fallback the page uses.

## One code path

`src/lib/help/answer.ts` has two halves that both routes use:

- `prepareHelp()` does everything before the model: AI on? question not empty? daily budget (3.5)? the per-user limit (20 a day, shared AI limiter)? retrieval? Nothing retrieved is a decline with no model call. Both routes call it and fail with the same HTTP statuses (400, 401, 429, 502, 503) **before** a stream is opened.
- `converse()` is the conversation with the model: the prompt (system prompt, the cited documents, the `Answer language:` line, the untrusted-question wording), the read-only tools (at most 3 rounds), the grounding rule (an answer with no citation and no tool is declined), the single `ai_usage` row. `answerQuestion()` calls it with `client.messages.create`; `streamHelpAnswer()` calls the same function with `client.messages.stream`. Only how a model turn is fetched differs, so the decline behaviour, language rule, injection handling and usage recording cannot drift apart. `stream.test.ts` checks that the same model output gives the same text and citations in both.

## Events

Each event is `event: <name>` and one `data:` line of JSON. A `: open` comment is sent first so a proxy forwards the headers at once.

| Event | Data | Meaning |
|---|---|---|
| `delta` | `{ text }` | The next piece of the answer. |
| `reset` | `{}` | Clear the text shown so far: the model had written text and then called a tool. |
| `citations` | `{ citations }` | The final list (same shape as `/ask`), sent after the last delta. Not sent for a decline. |
| `done` | `{ text, declined, usage }` | The final answer. **The client replaces what it showed with `text`.** `usage` is `{ inputTokens, outputTokens, cacheReadTokens }`. |
| `error` | `{ code }` | A code from `src/lib/error-codes.ts` (`AI_FAILED`, `RATE_LIMITED`, `AI_UNAVAILABLE`). The page translates it with `useApiError`. |

Every path ends with `done` or `error`. Headers: `Content-Type: text/event-stream`, `Cache-Control: no-store, no-transform`, `X-Accel-Buffering: no`.

**Declining while streaming.** Whether an answer is grounded is only known at the end (citations may come last), so the text is shown as it arrives, except that text that starts like the `NO_ANSWER` marker is held back (the marker is never shown). An answer that turns out ungrounded can therefore be visible for a moment and is then replaced by the fixed decline sentence when `done` arrives (`declined: true`). That is a visible difference from the plain route, which never shows such text. The page also drops the citations of a declined answer.

## Anthropic and Groq

- **Anthropic SDK** (`@anthropic-ai/sdk` 1.14.0): `client.messages.stream(params, { signal })`; the code reads `content_block_start` (a `tool_use` block) and `text_delta`, and takes the citations from `await stream.finalMessage()` (the citations also arrive as `citations_delta` events, which are not used for display). **This path is tested only with fake clients; it was not run against Anthropic's API.**
- **Groq** (`src/lib/ai/providers/groq.ts`): the adapter gained `messages.stream`, which sends `stream: true` with `stream_options.include_usage` and turns OpenAI-style chunks into the same raw events (`message_start`, `content_block_start/delta/stop`, `message_delta`, `message_stop`) and a `finalMessage()`. The final message is built from the whole text with the same function as a non-streaming answer, so it is identical to what `create` returns. Tool-call fragments are assembled by index.
  - **Emulated `[n]` citations:** the markers are removed from the text *while streaming* (`MarkerStripper` holds back a possible marker start, such as `[` or `【1`, until the next chunk decides; markers with a number that is not a passage stay in the text, as in the plain path). The numbers are **resolved after the stream ends**, from the whole text, into `citations_delta` events and the `citations` of the final message. Nothing is resolved incrementally. The text the user saw can differ from the final text only in spacing around a removed marker; `done.text` is authoritative.
  - **Errors:** a 429 or 5xx before the stream starts is retried (Retry-After, same policy as `create`); a chunk that is not JSON is a `malformed_response` error; a connection that ends before `[DONE]` or a finish reason is a `connection` error, never a silent end; a request timeout covers the whole stream.

## Abort, timeout, usage

- A client disconnect (`req.signal`) or cancelling the response body stops the generator, which aborts the request to the model (`signal` for the Anthropic SDK, `AbortController` for Groq).
- `HELP_STREAM_TIMEOUT_MS` (default 60000) is the overall limit: when it passes, the request to the model is aborted and an `error` event (`AI_FAILED`) is sent.
- `ai_usage` is written once, when an answer finishes. A stream that is aborted, times out or fails midway records nothing (as a failed plain answer does), so a full answer is never recorded twice but the tokens of a cut-off answer are not counted in the daily budget either. That understates spend slightly.

## The page

`src/app/(public)/help/page.tsx` reads the stream with `fetch` and `parseSse` (`src/lib/help/stream-client.ts`), appends deltas, follows the answer only while the reader is at the bottom of the page (scrolling up stops it; jumps are instant, never smooth), shows a Stop button while it runs (the partial text stays, marked as stopped), shows the sources when they arrive, and shows an error with `useApiError` (partial text stays, marked incomplete). It uses the plain `/ask` route when the stream cannot start (the fetch throws, the route answers 404, 405 or 501, or the answer is not an event stream). The answer container is one `aria-live="polite"` region with `aria-busy` while it streams, so a screen reader reads the finished answer once, not each word. The "thinking" pulse uses `motion-safe:`.

## Nginx

Both `docker/nginx/default.conf` and `deploy/nginx/taskhub.conf` have a `location = /api/v1/help/stream` with `proxy_buffering off`, `proxy_cache off`, `gzip off`, `proxy_next_upstream off` and `proxy_read_timeout 90s`. Both files pass `nginx -t` (nginx:stable image, run in Docker here with the upstream name mapped to localhost; the deploy file with a dummy htpasswd). A real request through Nginx to the app was not made.

## Measured (once)

`npm run ai:eval:help-stream` (needs a key; not part of CI) starts a throwaway MongoDB and `next dev`, signs in a worker, and asks 3 English and 3 Bangla questions of the evaluation sets through the stream route and then the plain route. Results: `docs/ai-eval-results/help-stream.{json,summary.txt}`, and the table in `docs/ai-evaluation-groq.md`. Measured with `openai/gpt-oss-120b` on Groq's free tier, not Claude, n=6.
