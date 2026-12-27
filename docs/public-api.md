# Public API and webhooks

Post tasks and review submissions from your own systems. The full reference is at `/api/docs` (and `docs/openapi.json`); this page is the short version.

## API keys

Sign in as a buyer and make a key on the page **API and webhooks** (`/buyer/developer`), or with `POST /api/v1/api-keys`. It has a name and the scopes it needs:

| Scope | Allows |
|---|---|
| `tasks:read` | list and read your tasks |
| `tasks:write` | post a task, close a task |
| `submissions:read` | list and read submissions on your tasks |
| `submissions:review` | approve and reject submissions |

The key looks like `th_live_` plus 64 hex characters and is shown **once**. Only its SHA-256 hash is stored, so a lost key cannot be recovered: revoke it (on the same page, or `DELETE /api/v1/api-keys/{id}`; effective at once) and make another. A buyer can have 5 active keys. Send it as `Authorization: Bearer th_live_...`. Each key is limited to 60 requests a minute (`429` with `Retry-After`).

## Endpoints (`/api/v1/external`)

| | |
|---|---|
| `GET /tasks`, `POST /tasks`, `GET /tasks/{id}`, `POST /tasks/{id}/close` | your tasks |
| `GET /submissions`, `GET /submissions/{id}`, `POST /submissions/{id}/approve`, `POST /submissions/{id}/reject` | submissions on your tasks |

A task's `completionDate` is its last day: a plain date (`YYYY-MM-DD`) takes work until midnight in Dhaka, a full timestamp is taken as it is. It must be in the future and at most one year away.

They run the same functions as the website: posting a task holds the reward of every slot in escrow, approving pays the worker from escrow exactly once (even if two calls arrive together), and a rejection needs a `reason` (10 to 500 characters, the worker reads it) and holds the reward for the dispute window so the worker can appeal. When many of your earlier rejections were overturned, an admin checks each new one, and the reward stays held until they decide. Money-moving calls accept an `Idempotency-Key` header: repeat a request with the same key and you get the stored answer, not a second charge. Someone else's task or submission is a `404`, never a `403`.

Every one of these operations has a field-by-field response schema in `docs/openapi.json` (the success body and the problem answers below), and a test runs the real handlers and checks their answers against those schemas, so the reference cannot drift from what the API sends. Task and submission answers are closed objects: a field not in the schema is a bug, not a surprise. Lists use cursor pagination: `?limit=` (1 to 100, default 20) and `?cursor=` (the `nextCursor` of the previous page; `null` means no more). Errors are [RFC 9457](https://www.rfc-editor.org/rfc/rfc9457) problem details (`application/problem+json`) with a stable `code`: `invalid_key`, `insufficient_scope`, `rate_limited`, `validation_failed` (422, with the invalid fields), `insufficient_coins` (402), `not_found`, `conflict`, and for the `Idempotency-Key`: `request_in_progress` (409), `idempotency_key_reused` (422, the same key with another request) and `idempotency_key_invalid` (400). Each operation in `docs/openapi.json` lists exactly the error statuses its handler can answer with (for these routes: 401, 403 and 429 from the key check, 400 and 422 for a bad body or a repeated `Idempotency-Key`, 402, 404, 409, and 503 when the database is unreachable), read from the route code by `scripts/openapi-statuses.ts`; a test fails when the code can answer with a status the document does not list.

## Webhooks

Add an endpoint on the page **API and webhooks**, or with `POST /api/v1/webhooks` (`url`, `events`). The URL must be a public `https://` address: `localhost`, private and internal addresses (10.x, 172.16-31.x, 192.168.x, 169.254.x, local IPv6) are refused when you add it **and again each time we connect**, we do not follow redirects, and a delivery times out after 10 seconds. You get a signing secret (`whsec_...`) once.

Events: `submission.created`, `submission.approved`, `submission.rejected`, `task.completed`. The body is `{ "id", "type", "created", "data" }`; for `submission.*` events `data` describes the submission (worker name and ID, task, status, reward; never an email address). When a worker appeals your rejection and an admin decides for the worker, you get `submission.approved` for a submission that was `submission.rejected` before, with `decidedBy: "admin"`.

`task.completed` is sent once per task, when every slot is taken and every submission on the task has been decided (approved, or rejected with no appeal left, whoever ended it: you, the clock, the worker or an admin). Its `data` is `{ taskId, taskTitle, requiredWorkers, approvedSubmissions, payableAmount, completedAt }`. It is not sent for a task that reached its deadline or was closed with open slots, nor while a rejection can still be appealed (an appeal could give the slot back). It travels the same signed, retried path as the other events.

Every request has the headers `TaskHub-Event`, `TaskHub-Delivery` and

```
TaskHub-Signature: t=<unix seconds>,v1=<hex HMAC-SHA256 of "<t>.<raw body>" with your secret>
```

Verify it with a constant-time compare and **reject a timestamp older than 5 minutes**, which stops a captured request from being replayed: [`docs/examples/verify-signature.mjs`](examples/verify-signature.mjs). Answer with any `2xx`. Anything else (or no answer) is tried again after 30 seconds, and then after longer and longer waits: 13 times in about 20 hours. Deliveries are at least once, so use the `TaskHub-Delivery` ID to ignore a repeat. The delivery log (30 days) is `GET /api/v1/webhook-deliveries`, and `POST /api/v1/webhook-deliveries/{id}/redeliver` sends one again: once at once, and later like a new one when that fails. The page shows the last 20 with a **Send again** button.

**Send a test** on the page (`POST /api/v1/webhooks/{id}/test`) sends one signed `ping` event with `data: { message }`, at once and only once, and says how your server answered. Both send at most 10 messages a minute per buyer.

## Try it

[`docs/examples/quickstart.mjs`](examples/quickstart.mjs) creates a task and prints every signed webhook it receives. A test (`src/lib/public-api.test.ts`) runs the same story against the real code: create a task by API, a worker submits, approve by API, and a signed webhook arrives at a local receiver for each step.

## Limits you should know about

- The signing secret is encrypted with `MFA_ENCRYPTION_KEY`, the same key as admin two-factor secrets; losing that key loses the ability to sign.
- Retries stop after 13 attempts (`src/lib/outbox-retries.ts`); use "redeliver" after that. A deployment without the background worker looks at the queue when somebody uses the site, so a retry can come later than planned there.
- A buyer can make 20 new keys and endpoints an hour (`developer_create`).
- On the public demo everybody shares the demo buyer. Its keys and webhooks are deleted a day after they were made (`src/lib/jobs/demo-keys.ts`).
