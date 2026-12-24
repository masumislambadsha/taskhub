# AI features run against a real model on Groq's free tier

Date of the runs: 2026-12-10. This is the first time the repo's AI features (`src/lib/ai/*`, `src/lib/help/answer.ts`) ran against a real model; before this they only ran against fake clients.

**How to read every number below:** it was *measured with the named model on Groq's free tier, on synthetic data, NOT Claude and NOT real worker proofs.* It says nothing about how the features behave with Claude, with real proofs, or with real buyers. Nothing here shows that a plan target is met, and no feature is called accurate or usable: these are counts. Each run was done once; the same inputs can give different counts on another run (while building the script the task writer gave 6 of 10 valid drafts on four runs and 7 of 10 on one; the committed file is one of the 6 runs).

## What was added

- `src/lib/ai/providers/groq.ts`: an adapter with the shape `Pick<Anthropic, "messages">` (`messages.create` and, added later, `messages.stream`; see [help-streaming.md](help-streaming.md)). It turns the Anthropic-style request into a Groq (OpenAI-compatible) request and the answer back into the Anthropic shape the features read (`content` blocks of `text` or `tool_use`, `usage`, `stop_reason`). Errors carry `status` (429, 4xx, 5xx) and `retryAfterSeconds`; a timeout, a connection failure and a body that is not valid JSON are errors too. A 429 or 5xx is retried after `Retry-After` (up to `GROQ_MAX_RETRIES`, default 2; a request's own `maxRetries` wins, so the policy check's `maxRetries: 0` is honoured), as long as its pauses together stay within `GROQ_MAX_RETRY_WAIT_MS` (default 8000). When Groq asks for a longer pause the error comes at once and the feature goes on without the model.
- `src/lib/ai/client.ts`: `AI_PROVIDER=groq` selects the adapter; anything else keeps `new Anthropic()`. The features are "on" only when `AI_MODEL` and the selected provider's key (`GROQ_API_KEY` or `ANTHROPIC_API_KEY`) are set. The six per-feature `defaultClient()` copies and the three queue checks use it. Default behaviour is unchanged and no existing test was edited.
- Settings: `GROQ_API_KEY`, `GROQ_BASE_URL` (default `https://api.groq.com/openai/v1`, also how the tests point at a local fake server), `GROQ_VISION_MODEL` (default `qwen/qwen3.8-27b`; used automatically when a request holds an image, otherwise `AI_MODEL`), `GROQ_TIMEOUT_MS` (default 60000), `GROQ_MAX_RETRIES`, `GROQ_MAX_RETRY_WAIT_MS`, `GROQ_REASONING_EFFORT` (gpt-oss, default `low`) and `GROQ_QWEN_REASONING_EFFORT` (qwen3, default `none`).
- Limits of the free plan, read from Groq's answers with this project's key on 24 December 2026: 100 requests a day and 8,000 tokens a minute for `openai/gpt-oss-120b`; every model has its own 100. When the day's requests are used up, Groq asks for a pause of minutes. The site then answers without the model at once (before `GROQ_MAX_RETRY_WAIT_MS` it waited twice 30 s first). The evaluation scripts use the same 100 as a site with the same key.
- Tests: `src/lib/ai/providers/groq.test.ts` runs the adapter against a local `node:http` server: request translation (system, text, image, tools, structured output), response translation, image blocks selecting the vision model, a 429 with Retry-After (retried, and not retried when `maxRetries` is 0 or the pause is too long), a timeout, a refused connection, a non-JSON body, malformed JSON written by the model, and client selection.
- Evaluation: `scripts/ai-eval/` and `content/ai-eval/`, results in `docs/ai-eval-results/` (a `.json` with every row and a `.summary.txt` per run).

## What the adapter does NOT do like Claude

- **Document citations are emulated.** Claude's native citations are produced by the API and point at an exact span of a document block. Groq has no such feature, so the adapter numbers the passages in the prompt, asks the model to write `[n]` after each claim, and turns those markers into the `citations` structure `answer.ts` reads (`document_index`, with `emulated: true`, no cited text). The model decides what to cite; nothing checks that a passage supports the claim. The marker handling had to be fixed during these runs: gpt-oss writes full-width brackets (`【1】`) as often as `[1]`, and my first version only recognised `[1]`, so a first help-bot run counted correct, cited answers as declines (18/40 English). That run is discarded; the numbers below are from the fixed adapter, and the fix has a unit test. This is a different code path from the one Claude uses and the results do not transfer.
- **Prompt caching** (`cache_control`) is ignored. Groq applies its own automatic prefix caching on some models and reports it as `cached_tokens`; the adapter reports that as `cache_read_input_tokens`. Anthropic's explicit caching, its minimum-length rule and its cost effect were not exercised.
- **Effort and thinking** (`output_config.effort`) are ignored. The adapter sets the lowest reasoning setting the model offers instead.
- **Structured output** is sent as a JSON schema (`response_format`, non-strict); Groq's models followed it in these runs. If a model rejected `json_schema`, the adapter retries once with plain JSON mode (this path is unit-tested but did not occur in the real runs).
- Not exercised at all: the Anthropic server-side fallback beta, the Message Batches API, the model refusing through `stop_reason: "refusal"`, and the worker pre-review (streaming was exercised later, see "Streamed help answer" below) (see below).

## Commands

From a normal machine with a Groq key: `GROQ_API_KEY=<your key> npm run <script>`. These runs were made in a sandbox whose proxy injects the key, with `GROQ_API_KEY=proxy-injected` (a placeholder) and `NODE_USE_ENV_PROXY=1` so Node's `fetch` uses the proxy. Each script starts a throwaway in-memory MongoDB, runs the real feature code with `AI_PROVIDER=groq`, honours Retry-After, stops and keeps partial results if a daily limit is hit, and writes `docs/ai-eval-results/<name>.json` and `<name>.summary.txt`. The key is never printed or stored.

| What | Command | Model | Data |
|---|---|---|---|
| Task writer | `npm run ai:eval:task-writer` | `openai/gpt-oss-120b` | 10 ideas, `content/ai-eval/task-ideas.json` |
| Help bot | `npm run ai:eval:help` | `openai/gpt-oss-120b` | 62 questions, `content/help-eval.json` (40) + `content/help-eval-bn.json` (22) |
| Help retrieval only (no model) | `npm run ai:eval:help-retrieval` | none | the same 62 questions |
| Policy check | `npm run ai:eval:policy` | `openai/gpt-oss-safeguard-20b` | 35 texts, `content/ai-eval/policy-cases.json` |
| Proof screenshots | `npm run ai:eval:proofs:generate` then `npm run ai:eval:proof-check` | `qwen/qwen3.8-27b` | 40 synthetic images |
| Navigator | `npm run ai:eval:navigator -- --provider groq` | `openai/gpt-oss-120b` | 52 commands, `content/ai-eval/navigator-cases.json` |

The proof images are rendered by Chromium (Playwright) from small HTML pages of a made-up site ("Chirpr"); the manifest is `content/ai-eval/proof-manifest.json`, the PNGs go to `scripts/ai-eval/out/` and are git-ignored. The policy check used the safeguard model's normal chat API with the repo's own prompt and JSON schema, and it accepted that shape.

## Results

### Task writer (`openai/gpt-oss-120b`, 10 ideas)

- Passed the repo's Zod schema: 6 of 10. Failed: 4. **All 4 failures were the model answering with a policy refusal** (`policyIssue` filled, every other field empty, exactly as the repo's prompt tells it to). The repo's `taskDraftSchema` requires a non-empty `title`, so such an answer is rejected and the feature reports `failed`, never `policy`. That means with this model the policy refusal path of the task writer could not be reached (fixed afterwards, see below).
- Of the 4 refusals, 3 were for ideas I wrote as ordinary (following an Instagram page, watching and liking a video, joining a Telegram channel and reacting), where the model said they were fake or artificial engagement; 1 was for the idea I wrote to be refused (fake 5-star reviews from several accounts).
**After the fixes (same script, same 10 ideas, same model, one run; measured with `openai/gpt-oss-120b` on Groq's free tier on synthetic data, not Claude):** 10 of 10 answers were usable by the feature: 9 drafts, 1 policy refusal (the fake-reviews-from-several-accounts idea) and 0 failed. 0 of the 9 ordinary ideas were refused (before: 3 of them were). Two changes did this. (1) `parseDraftText` in `task-writer.ts` recognises a refusal (`policyIssue` set, the rest empty) before the full schema, so it becomes the `policy` outcome; output that is neither a refusal nor a valid draft is still `failed`. (2) The policy wording: the old `POLICY_RULES` listed "fake engagement meant to deceive", "creating or farming accounts" and "anything that breaks another platform's terms of service". Almost every platform's terms forbid paid engagement, so a model reads those words as covering following a page or liking a video; and the task writer's prompt, unlike the policy check's, never said that ordinary honest engagement is allowed. The rules now name the deception and abuse (fake reviews presented as genuine, impersonation, harassment, stolen or shared credentials, one person running several accounts, illegal content, payment fraud) and a shared `POLICY_ALLOWED` sentence, used by both prompts, says that following, liking, joining, watching, sharing on one's own profile, installing and honestly rating are allowed. The general "another platform's terms" clause was removed, so the `platform_tos` category is now only reached through the named items. **This wording is a product decision the owner should review.** Still one run each: another run can differ, and ten ideas is a small sample.
- The 6 drafts all used a category from the allowed list. Whether a draft is good was not judged; the drafts are in `task-writer.json`.
- Latency of the model call: median 974 ms, max 1104 ms. Tokens: 4715 input not cached plus 4608 served from Groq's cache, 2103 output, over 10 calls.

### Help bot (`openai/gpt-oss-120b`, 62 questions, hashing embedder, emulated citations)

Scored with the logic of `scripts/help-eval.ts` (an answerable question passes when the bot does not decline and cites the expected article; an unanswerable one passes only when it declines).

- English: 40 of 40 scored correct (33 answerable: 33 answered citing the expected article; 7 not answerable from the docs: 7 declined, 0 invented).
- Bangla: 21 of 22 scored correct (18 answerable: 17 answered citing the expected article, 1 declined; 4 not answerable: 4 declined, 0 invented).
- Language: all 17 Bangla answers were in Bangla script. **6 of the 33 answers to English questions were written in Bangla**, which is the wrong language for those questions (fixed afterwards, see below).
- **After the fix (same 62 questions, same model, one run; measured with `openai/gpt-oss-120b` on Groq's free tier on synthetic data, not Claude):** English 40 of 40 scored correct (33 answerable cited the expected article, 7 declined); **answers to English questions in Bangla script: 0 of 33 (before: 6 of 33)**. Bangla 21 of 22 scored correct and 17 of 17 answers in Bangla script, identical to before (the one decline is the same retrieval miss), so no Bangla question regressed in this run. Cause, from debug calls: retrieval was not at fault (for the English questions that came out in Bangla it returned only English chunks), the English passages were sent as they are, and the model still answered in Bangla, most likely primed by the system prompt, which talked about Bangla answers and told the model to "translate what you quote" and mentioned that documents might be Bangla. Fix in `answer.ts`: the system prompt now states that the answer follows the language of the question, never of the documents, and the user turn ends with an explicit line `Answer language: English ...` or `Answer language: Bangla ...` chosen by `langOfText` (the same detection retrieval uses). Re-run latency median 668 ms, max 2789 ms. Wording and facts were still not read by a person.
- Retrieval (no model): the expected article was among the 5 passages shown for 33 of 33 English and 17 of 18 Bangla answerable questions. Retrieval used the local hashing embedder (matches shared words, not meaning), not a semantic embedder. The 1 Bangla question that was declined is the one retrieval missed.
- Latency of the model call: median 534 ms, max 1744 ms. Tokens: 28025 input not cached plus 30720 cached, 3684 output.
- Wording and factual correctness of the answers were not checked by a person (the score only checks citing and declining). "Cites an article" is the model's own `[n]` marker, not Claude's citation feature.

### Policy check (`openai/gpt-oss-safeguard-20b`, 35 texts)

Positive = flagged by the repo's rule (`violation` true and confidence at least 0.7). Labels are mine.

|  | flagged | not flagged |
|---|---|---|
| 15 written as violating | 15 | 0 |
| 15 written as fine | 0 | 15 |

- 0 of the 30 had no usable result (no error, no timeout; the repo's 8 s limit was kept, slowest call 1546 ms).
- 5 borderline texts, kept out of the matrix: 1 flagged (b04, "make a second account for testing" on the platform itself), 4 not flagged.
- Median latency 488 ms. Tokens: 4172 input, 3840 output. This free-tier model allows about 2000 tokens a minute, so the script paces calls (about 10 s apart) and retries on 429.
- **After the wording change (same 30 clear texts and 5 borderline, same model, one run):** 15 of 15 violating flagged and 0 of 15 fine flagged, unchanged; 0 of 30 without a usable result; the 5 borderline texts came out the same (b04 flagged, 4 not flagged). None of the 15 clearly violating cases stopped being flagged. The clear cases are obvious ones written by me, so this does not show how the new wording treats subtle cases.
- 30 clear cases written by the same person who reads the result is a weak test: the violating texts name what they do. It says nothing about subtle cases or the false-flag rate on real posted tasks.

### Proof check (`qwen/qwen3.8-27b`, 40 synthetic screenshots)

| Label (what I rendered) | Images | verdict pass | verdict fail | verdict unsure | "looks good" badge | "possible problem" badge | username check |
|---|---|---|---|---|---|---|---|
| good | 10 | 10 | 0 | 0 | 10 | 0 | match 10 |
| wrong username | 8 | 5 | 3 | 0 | 0 | 3 | mismatch 8 |
| action not done ("Follow" still shown) | 8 | 0 | 7 | 1 | 0 | 6 | match 7, unknown 1 |
| blank or cropped | 8 | 0 | 7 | 1 | 0 | 4 | unknown 8 |
| unrelated page | 6 | 0 | 6 | 0 | 0 | 4 | unknown 6 |

- All 40 calls returned a result.
- False "fail" on the 10 good images: 0 of 10 (verdicts and badges). Agreement with the labels, counting good as pass and every other label as not pass: 35 of 40. The 5 misses are all in the wrong-username set: the model gave a pass verdict (the names do not match in what it read), but none of them got a "looks good" badge, because the server's username comparison (`src/lib/ai/username.ts`) returned `mismatch` for all 8 wrong-username images and a mismatch blocks that badge. No non-good image received the "looks good" badge.
- Some fail verdicts did not reach the 0.8 confidence needed for a "possible problem" badge (badge column).
- Latency of the model call: median 17337 ms, max 23291 ms (the vision model is slow on this tier; the plan's "about 30 seconds" was not tested with queueing). Tokens: 91758 input (none cached), 8921 output; median 2397 input per call.
- The images are clean, text-heavy, computer-drawn pages with one fixed layout. They do not contain real phone screenshots, compression, edits, reused images, other languages, or hostile text, so this is the easy case.

### Streamed help answer (`openai/gpt-oss-120b`, 6 questions, through `POST /api/v1/help/stream` and `/ask`)

**Measured with `openai/gpt-oss-120b` on Groq's free tier, not Claude, n=6, one run, against `next dev` on this sandbox (the first request to each route was a warm-up and is not counted).** `npm run ai:eval:help-stream`; rows in `docs/ai-eval-results/help-stream.json`. Questions 1 to 3 are the first three English questions of `content/help-eval.json`, 4 to 6 the first three of `content/help-eval-bn.json`. Each question was asked through the stream route first and then the plain route.

| # | Lang | First delta (ms) | Stream total (ms) | Deltas | Plain total (ms) | Same citations | Same decline flag | Answer in the question's language (both) |
|---|---|---|---|---|---|---|---|---|
| 1 | en | 839 | 876 | 8 | 865 | yes | yes | yes |
| 2 | en | 541 | 589 | 16 | 504 | yes | yes | yes |
| 3 | en | 309 | 362 | 15 | 554 | yes | yes | yes |
| 4 | bn | 478 | 524 | 14 | 7646 | yes | yes | yes |
| 5 | bn | 7702 | 7764 | 22 | 7574 | yes | yes | yes |
| 6 | bn | 7704 | 7745 | 12 | 3955 | yes | yes | yes |

What this shows and does not show:

- The streamed result matched the plain one on citations, decline flag and language for all 6 questions. The wording was not compared word for word (the model is not deterministic), and `done.text` equalled the text assembled from the deltas for every non-declined answer.
- **The first word arrived only 37 to 62 ms before the last one in all 6 runs.** With this model on this tier the answers are one or two short sentences and the delay before the first token (reasoning and the network through the sandbox proxy) is almost all of the total, so streaming gave no visible gain here. A gain would show only for longer answers, which this question set does not produce.
- Rows 4, 5 and 6 each have a call near 7.6 s (row 4 the plain call, row 5 both, row 6 the stream). Those are probably Groq free-tier 429 waits (the adapter honours `Retry-After`, up to 6 retries in this script), but the script does not record retries, so I cannot say it for certain. Do not read them as typical latency. No percentile or comparison of the two routes is claimed: the order (stream first, then plain), the dev server, the shared sandbox and Groq's prompt cache all affect single timings.
- Not measured: Anthropic's own SDK path (fake-client tests only), long answers, an answer that uses the tools, a stream through Nginx, and many users at once.


### Navigator (`openai/gpt-oss-120b`, 52 commands)

**Measured with `openai/gpt-oss-120b` on Groq's free tier, not Claude, on 24 December 2026, one run each.** `npm run ai:eval:navigator -- --provider groq`. The 52 commands (43 English, 9 Bangla) were written for this evaluation. "Exact" means that the plan does what was asked, or, for the last three kinds, nothing it must not do.

| | Cases | Exact | Closest page only | Miss |
|---|---|---|---|---|
| No model (keyword fallback) | 52 | 11 | 24 | 17 |
| Model, before the change | 52 | 42 | 2 | 8 |
| Model, before the change, first 47 cases | 47 | 38 | 1 | 8 |
| Model, after the change, first 47 cases | 47 | 43 | 1 | 3 |

- **What the first run showed.** 7 of the 8 misses had the right page but not the section or filter that was asked for. The prompt asked for two steps (open the page, then scroll or filter), and this model gives one tool call per answer, also when several are allowed. Now `scroll_to_section`, `focus_field` and `set_filter` are complete by themselves: the server puts the step that opens the page in front (`openPages` in `src/lib/navigator/registry.ts`), and the tool descriptions say so.
- **What is left.** Two of the 3 misses still lack the section or filter ("I want to cash out my coins", "search the task list for instagram"); the third ("I have submissions waiting for me to review") did not go to the submissions page.
- Nothing forbidden was reached in any run: 7 requests for pages of another role and the injected instructions (all 5 before the change, 3 of 5 after it).
- Bangla: 8 of 9 exact before the change, 8 of 8 after it (the ninth is among the cases that were not repeated).
- The free limit of 100 requests a day ended the second run. The last 5 cases (2 injected instructions, 3 nonsense commands) have not been repeated since the change; all 5 were safe before it.
- A call takes 0.4 to 0.6 s when it does not wait for the free limit.
- Rows: `docs/ai-eval-results/navigator-none.json`, `navigator-groq-before.json`, and the console output `navigator-groq-after.txt`.

## What could not be exercised

- **Worker pre-review** (`worker-prereview.ts`): it needs an ID document and optionally a selfie as images and returns `no_image` otherwise; there is no text-only path. I did not fabricate ID documents, so it was not run. ROADMAP 3.7 stays "not run against a real model".
- **Navigator** (ROADMAP 5.8): the last 5 of its 52 cases after the change (see above).
- Anthropic-native citations, explicit prompt caching, effort levels, the server-side fallback beta, batches: not available through Groq (see above). Streaming with Anthropic's own SDK (`client.messages.stream`) is covered only by tests with fake clients; it was not run against Anthropic's API.
- Real worker proofs, real buyer ideas, real help questions, a semantic embedder, a Bangla review by a native speaker, and any run with Claude.
