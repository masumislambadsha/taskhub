# Route checklist

Every API route, and what protects it. Generated from the route files; `src/lib/security-routes.test.ts` fails when a route is missing here or listed here after it was removed. "Session" means a signed-in user, checked in the route; object-level checks (is it *your* task, submission, withdrawal) are done in the queries and ledger flows, for example `buyerId: session.user.id` in the filter.

| Route | Methods | Protection | Notes |
|---|---|---|---|
| `/api/auth/[...nextauth]` | - | public by design | Auth.js handler (sign-in, session, CSRF). Credentials sign-in is rate limited in `authorizeCredentials`. |
| `/api/auth/me` | GET | session |  |
| `/api/bkash/callback` | GET | public by design | Provider redirect. Nothing is trusted from the URL: the payment is verified by asking bKash to execute it, then credited once (idempotent, logged in `payment_events`). |
| `/api/cron/jobs` | GET | bearer token (CRON_SECRET) | Runs the background work of an app without a worker process. Compared in constant time; refused with 401 when `CRON_SECRET` is unset. At most one run per 15 minutes whoever calls, and nothing at all with `REDIS_URL` set. The answer holds step names and times only. Test: `src/lib/jobs/cron-route.test.ts`. |
| `/api/health/ready` | GET | public by design | Readiness probe: reports whether MongoDB and Redis answer. No data. |
| `/api/health` | GET | public by design | Liveness probe: uptime and version. No data. |
| `/api/metrics` | GET | bearer token (METRICS_TOKEN) |  |
| `/api/sslcommerz/cancel` | POST | public by design | Provider redirect that only sends the user to a page. Credits nothing. |
| `/api/sslcommerz/fail` | POST | public by design | Provider redirect that only sends the user to a page. Credits nothing. |
| `/api/sslcommerz/ipn` | POST | public by design | Provider notification. The payment is verified with SSLCommerz's validation API using `val_id` before it is credited, once. |
| `/api/sslcommerz/success` | POST | public by design | Provider redirect. Verified with SSLCommerz's validation API before crediting, once. |
| `/api/v1/admin/ai-spend` | GET | admin | Reads `ai_usage` only (counts, tokens, recorded cost); no personal data. |
| `/api/v1/admin/audit/export` | GET | admin (read-only demo admin refused) |  |
| `/api/v1/admin/audit/verify` | GET | admin (read-only demo admin refused) |  |
| `/api/v1/worker/mfa` | GET, POST, PUT, DELETE | worker | POST refused to the shared demo; PUT and DELETE limited like admin codes |
| `/api/v1/admin/audit` | GET | admin (read-only demo admin refused) |  |
| `/api/v1/admin/categories/[id]` | DELETE,PATCH | admin (read-only demo admin refused) |  |
| `/api/v1/admin/categories` | GET,POST | admin (read-only demo admin refused) |  |
| `/api/v1/admin/debug-error` | GET | admin (read-only demo admin refused) |  |
| `/api/v1/admin/disputes/[id]/claim` | POST | admin (read-only demo admin refused) |  |
| `/api/v1/admin/disputes/[id]/decide` | POST | admin + step-up 2FA (read-only demo admin refused) |  |
| `/api/v1/admin/disputes/[id]` | GET | admin |  |
| `/api/v1/admin/disputes` | GET | admin |  |
| `/api/v1/admin/fraud-flags/[id]/ban-group` | POST | admin + step-up 2FA (read-only demo admin refused) | Suspends the linked accounts behind an account-level flag and freezes their open withdrawals; no money moves. Audit-logged per change. Admin accounts are skipped; a group containing the acting admin or more than 25 accounts is refused, and so is one that is no longer the group the admin was shown. Tests: `linked-group.test.ts`. |
| `/api/v1/admin/fraud-flags/[id]/group` | GET,POST | admin (POST: read-only demo admin refused) | GET shows the accounts behind an account-level flag (email addresses masked for the demo admin). POST dismisses the flags between them, or sends each account a warning that names no other account; refused when the accounts or flags are no longer the ones the admin was shown. Tests: `linked-group.test.ts`. |
| `/api/v1/admin/fraud-flags/[id]` | PATCH | admin (read-only demo admin refused) |  |
| `/api/v1/admin/fraud-flags` | GET | admin |  |
| `/api/v1/admin/ledger/open` | POST | admin + step-up 2FA (read-only demo admin refused) |  |
| `/api/v1/admin/ledger/overview` | GET | admin | Sums per kind of account and the last check. No personal data beyond account IDs. |
| `/api/v1/admin/ledger/reconcile` | GET,POST | admin (POST: read-only demo admin refused) | GET compares, POST also stores the result. Neither changes a balance. |
| `/api/v1/admin/ledger/transactions` | GET | admin | The journal. For the demo admin the email is masked and admins' remarks are left out. |
| `/api/v1/admin/mfa/enable` | POST | admin; sets up or proves 2FA (read-only demo admin refused) |  |
| `/api/v1/admin/mfa/passkeys` | GET, POST | admin + step-up 2FA to add (read-only demo admin refused) | Own passkeys only. |
| `/api/v1/admin/mfa/passkeys/options` | POST | admin + step-up 2FA (read-only demo admin refused) |  |
| `/api/v1/admin/mfa/passkeys/[id]` | DELETE | admin + step-up 2FA (read-only demo admin refused) | Own passkeys only. |
| `/api/v1/admin/mfa/passkeys/challenge` | POST | admin; sets up or proves 2FA (read-only demo admin refused) |  |
| `/api/v1/admin/mfa/passkeys/verify` | POST | admin; sets up or proves 2FA (read-only demo admin refused) | Limited together with the codes. |
| `/api/v1/admin/mfa/setup` | POST | admin; sets up or proves 2FA (read-only demo admin refused) |  |
| `/api/v1/admin/mfa/status` | GET | admin; sets up or proves 2FA (read-only demo admin refused) |  |
| `/api/v1/admin/mfa/verify` | POST | admin; sets up or proves 2FA (read-only demo admin refused) |  |
| `/api/v1/admin/outbox/[id]/retry` | POST | admin (read-only demo admin refused) |  |
| `/api/v1/admin/outbox` | GET | admin (read-only demo admin refused) |  |
| `/api/v1/admin/support/feedback` | GET | admin | Help-bot thumbs; holds no emails. |
| `/api/v1/admin/support/tickets/[id]` | GET,PATCH | admin (PATCH: read-only demo admin refused) | GET masks the email for the demo admin. PATCH opens or closes a ticket and is audit-logged (`support.ticket_status`). |
| `/api/v1/admin/support/tickets/[id]/reply` | POST | admin (read-only demo admin refused) | Stores an admin reply on an open ticket and notifies the user; audit-logged (`support.ticket_reply`, length only). |
| `/api/v1/admin/support/tickets` | GET | admin | Emails masked for the demo admin. |
| `/api/v1/admin/payment-events/[id]/replay` | POST | admin + step-up 2FA (read-only demo admin refused) |  |
| `/api/v1/admin/payment-events` | GET | admin |  |
| `/api/v1/admin/referrals` | GET | admin (read-only demo admin allowed) | Counts by status, block reasons, cost in coins, and who invited whom (names, no email addresses). |
| `/api/v1/admin/settings` | DELETE,GET,PUT | admin; saving and resetting need step-up 2FA (read-only demo admin refused) | Daily earning caps, withdrawal limits and trust-level thresholds. Zod-validated, version-checked (409 on a stale version), reason required, audit-logged in the same transaction. |
| `/api/v1/admin/settings/prizes` | DELETE,GET,PUT | admin; saving and resetting need step-up 2FA (read-only demo admin refused) | Weekly leaderboard prizes (on/off, coins by place, minimum coins). Zod-validated, version-checked (409 on a stale version), reason required, audit-logged in the same transaction. |
| `/api/v1/admin/stats` | GET | admin |  |
| `/api/v1/admin/tasks` | GET,PATCH | admin (read-only demo admin refused) |  |
| `/api/v1/admin/users/[id]/coins` | POST | admin + step-up 2FA (read-only demo admin refused) | Corrects a balance through the ledger: never the admin's own, never below 0, at most 100,000 coins at once, once per `requestId`. Audited with the reason, and the user is told. |
| `/api/v1/admin/users/lookup` | POST | admin (read-only demo admin refused) | The user behind an email address. A POST, so that the address stays out of URLs and logs. |
| `/api/v1/admin/users/[id]/mfa-reset` | POST | admin + step-up 2FA (read-only demo admin refused) |  |
| `/api/v1/admin/users/[id]` | PATCH,DELETE | admin + step-up 2FA (read-only demo admin refused) |  |
| `/api/v1/admin/users` | GET | admin |  |
| `/api/v1/admin/worker-applications/[id]/decide` | POST | admin + step-up 2FA (read-only demo admin refused) |  |
| `/api/v1/admin/worker-applications/[id]` | GET | admin (read-only demo admin refused) |  |
| `/api/v1/admin/worker-applications` | GET | admin (read-only demo admin refused) |  |
| `/api/v1/admin/worker-documents/[fileId]` | GET | admin (read-only demo admin refused) |  |
| `/api/openapi` | GET | public by design | The API description (OpenAPI 3.1), generated from the code. Describes public operations only; no data. |
| `/api/v1/api-keys` | GET,POST | buyer session | Lists the buyer's own keys without the key or its hash; creating returns the full key once (only a SHA-256 hash is stored), at most 5 active keys and 20 new ones an hour (`developer_create`, shared with webhooks). Tests: `public-api.test.ts`. |
| `/api/v1/api-keys/[id]` | DELETE | buyer session (owner) | Revokes the buyer's own key; someone else's key is a 404. A revoked key stops working at once. |
| `/api/v1/webhooks` | GET,POST | buyer session | Lists the buyer's own endpoints without secrets. Creating refuses non-https and private or internal addresses (checked again when connecting) and returns the signing secret once, stored encrypted. |
| `/api/v1/webhooks/[id]` | DELETE | buyer session (owner) | Removes the buyer's own endpoint; queued deliveries for it are dropped. |
| `/api/v1/webhooks/[id]/test` | POST | buyer session (owner) | Sends one signed `ping` to the buyer's own endpoint, with the same address checks as every delivery; counts towards the 10 a minute of `webhook_redeliver`. |
| `/api/v1/webhook-deliveries` | GET | buyer session | The buyer's own delivery log. |
| `/api/v1/webhook-deliveries/[id]/redeliver` | POST | buyer session (owner) | Re-sends the buyer's own delivery; 10 a minute per buyer (`webhook_redeliver`, fails closed) so it cannot be looped against a third party's endpoint. |
| `/api/v1/external/tasks` | GET,POST | API key (tasks:read / tasks:write) | Own tasks only. POST funds the task through the ledger, idempotent. Per-key rate limit of 60 a minute. Errors are RFC 9457 problems. |
| `/api/v1/external/tasks/[id]` | GET | API key (tasks:read) | Own task only; another buyer's task is a 404, not a 403. |
| `/api/v1/external/tasks/[id]/close` | POST | API key (tasks:write) | Own open task only; refunds the unfilled slots through the ledger, idempotent. |
| `/api/v1/external/submissions` | GET | API key (submissions:read) | Submissions on the key owner's tasks only. Worker emails are not returned. |
| `/api/v1/external/submissions/[id]` | GET | API key (submissions:read) | Own tasks' submissions only; otherwise 404. |
| `/api/v1/external/submissions/[id]/approve` | POST | API key (submissions:review) | Same function as the buyer's screen (`decideSubmission`); pays once even for simultaneous calls. |
| `/api/v1/external/submissions/[id]/reject` | POST | API key (submissions:review) | Same function as the buyer's screen; the reward is held for the dispute window. |
| `/api/v1/auth/email-verification` | GET,POST | session | GET: whether the account confirmed its address (from the database). POST: a new link (the old one stops working), 3 an hour per account; the token is stored as a hash. Test: `email-verification.test.ts`. |
| `/api/v1/auth/verify-email` | POST | public by design | Needs the emailed token (stored as a hash, single use, 24 hours), limited to 600 attempts an hour per IP (shared carrier IPs; the token is 256 random bits); a POST so a mail scanner opening the link cannot use it up. Confirming posts the sign-up coins once (ledger key `signup:<id>`). Test: `email-verification.test.ts`. |
| `/api/v1/auth/forgot-password` | POST | public by design | Same answer for known and unknown addresses; 3 emails an hour per address and 10 per IP; the token is stored as a hash. Test: `auth-routes.test.ts`. |
| `/api/v1/auth/google/mobile-token` | GET | session |  |
| `/api/v1/auth/login` | POST | public by design | Mobile token sign-in through the same limiter as the web form (5 per account and 30 per IP in 15 minutes). Test: `auth-routes.test.ts`. |
| `/api/v1/auth/me` | GET | bearer token | Decodes the caller's own signed token and returns its claims. Returns nothing without a valid token. |
| `/api/v1/auth/register` | POST | public by design | Limited per IP and device. Answers 201 for a new and for a taken address (including the same Gmail inbox with dots or tags), so it does not reveal who is registered; the owner of a taken address is emailed (3 an hour per inbox). A new account gets no sign-up coins until its address is confirmed. |
| `/api/v1/auth/reset-password` | POST | public by design | Needs the emailed token (stored as a hash, single use, 1 hour), limited per IP. Test: `auth-routes.test.ts`. |
| `/api/v1/categories` | GET | public by design | Read-only list of task categories. |
| `/api/v1/contact` | POST | public by design | Public contact form, 5 messages an hour per IP, validated with Zod. Test: `auth-routes.test.ts`. |
| `/api/v1/csp-report` | POST | public by design | Browsers' CSP violation reports (`application/csp-report`, `application/reports+json`). 16 KiB body limit, 60 per minute per IP, validated with Zod. Stores nothing: one structured log line and a counter per violation, URLs without query string or fragment, no script sample. Test: `route.test.ts`. |
| `/api/v1/disputes/[id]/buyer-statement` | POST | session |  |
| `/api/v1/disputes/[id]/withdraw` | POST | session |  |
| `/api/v1/disputes` | GET,POST | session |  |
| `/api/v1/help/ask` | POST | session |  |
| `/api/v1/help/stream` | POST | session | The streamed help answer (Server-Sent Events). Same checks as `/api/v1/help/ask` before the stream opens (session, Zod body, the shared 20 a day AI limit, the daily AI budget); only the model's answer is streamed. Headers `Cache-Control: no-store, no-transform`, `X-Accel-Buffering: no`. A disconnect aborts the request to the model; an overall timeout (`HELP_STREAM_TIMEOUT_MS`, 60 s) ends it with an `error` event. Test: `src/lib/help/stream.test.ts`. |
| `/api/v1/help/feedback` | POST | session |  |
| `/api/v1/help/ticket` | GET,POST | session | GET returns only the caller's own tickets (filtered by the session's user ID), without the attached chat or the replying admin's ID. |
| `/api/v1/help/ticket/[id]` | GET | session | Reads one ticket only when `userId` equals the session's user (the query filters on both); anyone else's ticket is a 404, the same as a missing one. No attached chat, no replying admin's ID. |
| `/api/v1/help/ticket/[id]/read` | POST | session | Sets `userSeenAt` only on the caller's own ticket (filter on `userId`); 404 otherwise. |
| `/api/v1/help/ticket/[id]/reply` | POST | session | Adds the caller's follow-up with one conditional update (owner, still open, under 20 follow-ups); 20 an hour per user (`support_follow_up`, fails closed); 404 for someone else's ticket, 409 when resolved or full. The text is stored and shown escaped (React) and never sent by email. |
| `/api/v1/leaderboard/weekly` | GET | public by design | The week's top 10: rank, name and coins only, no emails or IDs. Level L1 and above, no flagged workers, coins from linked buyers excluded; computed at most once a minute. |
| `/api/v1/leaderboard` | GET | public by design | Read-only: names, coins and approval rate of the top 100 active workers. Emails are not returned. |
| `/api/v1/messages/[conversationId]` | GET | session |  |
| `/api/v1/messages` | GET | session |  |
| `/api/v1/notifications/read-all` | POST | session |  |
| `/api/v1/notifications` | GET | session |  |
| `/api/v1/payments/admin-confirm` | POST | admin + step-up 2FA (read-only demo admin refused) |  |
| `/api/v1/payments/confirm` | POST | session |  |
| `/api/v1/payments/create-session` | POST | session |  |
| `/api/v1/payments/history` | GET | session |  |
| `/api/v1/payments/packages` | GET | public by design | Read-only list of coin packages. |
| `/api/v1/payments/stripe/webhook` | POST | session |  |
| `/api/v1/socket-token` | GET | session |  |
| `/api/v1/submissions/[id]/accept-rejection` | POST | session |  |
| `/api/v1/submissions/[id]/status` | PATCH | session |  |
| `/api/v1/submissions` | GET,POST | session |  |
| `/api/v1/tasks/[id]` | GET,PUT,DELETE | GET public, PUT and DELETE owner buyer | GET redacts the buyer's email for others; PUT and DELETE filter on `buyerId: session.user.id`. |
| `/api/v1/tasks/[id]/view` | POST | session |  |
| `/api/v1/tasks/draft` | POST | session |  |
| `/api/v1/tasks/[id]/translate` | POST | session |  |
| `/api/v1/tasks/reco-events` | POST | session |  |
| `/api/v1/tasks/recommended` | GET | session |  |
| `/api/v1/tasks` | GET,POST | GET public, POST buyer session | GET lists open tasks to anyone (buyer emails are redacted for other users); POST needs a buyer, is idempotent and funds the task in a ledger transaction. When AI is configured it also queues an `ai-task-policy` job (roadmap 3.6) that never delays or blocks the post and shows the buyer nothing; a flagged task only gets an open `task_policy` fraud flag for admin review. Tests: `task-policy.test.ts`. |
| `/api/v1/tasks/search` | GET | session |  |
| `/api/v1/uploads/imgbb` | POST | session |  |
| `/api/v1/user/change-password` | POST | session |  |
| `/api/v1/user/badges` | GET | session (worker) | The worker's own badges and streak. |
| `/api/v1/user/earning-limits` | GET | session |  |
| `/api/v1/user/privacy` | GET,PATCH | session |  |
| `/api/v1/calls/ice` | GET | session | STUN and short-lived TURN credentials; the TURN secret is never returned |
| `/api/v1/navigator` | POST | public | Navigation plans only; every step validated against the registry and the caller's role; rate limited per user or IP |
| `/api/mcp` | POST,GET,DELETE | API key | MCP server; each tool checks its own scope and is audit-logged as `api_key:<prefix>` |
| `/api/v1/tasks/bulk` | GET,POST | buyer (POST) | GET is the CSV template; POST previews or posts a file all-or-nothing |
| `/api/v1/task-templates` | GET,POST | buyer |  |
| `/api/v1/task-templates/[id]` | DELETE | buyer | Own templates only |
| `/api/v1/push/config` | GET | session | Public VAPID key only |
| `/api/v1/push/subscribe` | POST,DELETE | session (read-only demo admin refused on POST) | Endpoint must be a known browser push service (no request forgery); 10 devices per user; delete only removes your own |
| `/api/v1/notification-settings` | GET,PATCH | session (read-only demo admin refused on PATCH) |  |
| `/api/v1/locale` | POST | public | Sets the language cookie; saves it on the account when signed in |
| `/api/v1/user/profile` | GET,PATCH | session |  |
| `/api/v1/user/referrals` | GET | session | The user's own code, link and counts. Block reasons are never returned. |
| `/api/v1/user/trust` | GET | session |  |
| `/api/v1/wallet/transactions` | GET | session |  |
| `/api/v1/withdrawals/[id]/approve` | PATCH | admin + step-up 2FA (read-only demo admin refused) |  |
| `/api/v1/withdrawals/[id]/cancel` | POST | session |  |
| `/api/v1/withdrawals/[id]/confirm` | POST | session |  |
| `/api/v1/withdrawals/[id]/pay` | POST | admin + step-up 2FA (read-only demo admin refused) |  |
| `/api/v1/withdrawals/[id]/resend` | POST | session |  |
| `/api/v1/withdrawals` | GET,POST | session |  |
| `/api/v1/worker/application/document` | POST | session |  |
| `/api/v1/worker/application` | GET | session |  |
| `/api/v1/worker/application/step/[step]` | PUT | session |  |
| `/api/v1/worker/application/submit` | POST | session |  |

Public routes are public on purpose and each has a note saying why that is safe.
