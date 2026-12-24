# Security

What the assets and attack paths are, what a review of this codebase found, what was fixed (each with the test that proves it), and what is still open. Written by the person who wrote most of the code, so read it as a self-review, not an independent audit or a penetration test. A second review by an AI agent that did not write the code is in [security-review-2.md](security-review-2.md), and a third, of what was merged after it, in [security-review-3.md](security-review-3.md) (neither is a substitute for a human tester).

## How the review was done

1. Every API route (93 at the time) was classified by what protects it: [security-routes.md](security-routes.md). A test fails when a route is added without an entry.
2. The routes with no session, admin or signature check were read in full, as were the owner-scoped routes that touch money (task edit and delete, submission approval).
3. Dependencies were audited with `npm audit` in the web app and in the realtime server.
4. Response headers were checked, and the browser tests were run against the result.
5. Every place that sets CORS headers or reads a request body (the API routes, the realtime server, Nginx) was read, and the limits were written down and tested (see "Request size and CORS").
6. The Content-Security-Policy was moved to a per-request nonce and loaded in headless Chromium against a production build (see "Content security policy").

Not done: a penetration test, a review of every server component and page, fuzzing, a review of the infrastructure (the VPS, Nginx, Atlas), or a review of the mobile app (a separate repository).

## Threat model

| Asset | Who wants it | Main abuse cases | What stands in the way |
|---|---|---|---|
| **Coins** (the ledger, escrow, withdrawals) | Cheaters, fraud rings, a compromised admin | Spending twice, paying a submission twice, withdrawing more than owned, minting coins through a fake payment, collecting bonuses with many accounts | Double-entry ledger in MongoDB transactions with idempotency keys ([ADR 0002](adr/0002-coin-ledger.md)); payments are credited only after asking the provider; withdrawal confirmation by email, limits, risk scores, admin two-factor step-up; device and payout-number linking ([roadmap 3.2](../ROADMAP.md)); daily earning caps; every admin action audited |
| **Accounts and sessions** | Anyone | Password guessing, credential stuffing, account takeover by reset link, finding who is registered | Login limits (5 per account and 30 per IP in 15 minutes) on the web *and* the mobile endpoint; uniform answers in forgot-password; hashed single-use reset tokens; suspended accounts refused; sign-up answers the same for a taken address, and a new password account has no coins and cannot earn, withdraw or top up until it opens an emailed one-time link ([review 2](security-review-2.md#email-verification-added-after-the-review)) |
| **ID documents** | Anyone, insiders | Reading another person's ID, a leaked link | Private GridFS bucket, never a public URL, 5-minute links bound to one admin, demo admin refused, every view audited, deleted 30 days after a rejection |
| **Admin power** | Attackers, a stolen admin password | Changing roles, approving withdrawals, deleting users | TOTP two-factor per login, step-up for dangerous actions, audit log that the app cannot edit, a read-only demo admin |
| **Chat** | Other users | Reading or sending in someone else's conversation, flooding | Token-verified sockets (identity from the token only), participant checks on every event, conversation must belong to a real task, shared rate limit |
| **Availability** | Anyone | Request floods, memory exhaustion, queue floods | Rate limits shared by all instances (in Redis, or in the database on Vercel), request size limits, two instances behind Nginx, alerts ([observability](../ROADMAP.md)) |
| **Privacy** | Anyone | Reading emails, last-seen, risk scores | Emails redacted for other users, last seen can be hidden, risk scores and flag reasons never shown to workers, IPs stored only as keyed hashes |

## Found in this review and fixed

| # | Severity | Finding | Evidence | Fix | Test |
|---|---|---|---|---|---|
| 1 | High | The mobile token sign-in (`/api/v1/auth/login`) had **no rate limit**: only the web form was limited, so passwords could be guessed without limit | `src/app/api/v1/auth/login/route.ts` called bcrypt directly | Goes through the same `authorizeCredentials` as the web form: same limits, suspended check and device recording | `auth-routes.test.ts`: five wrong guesses from five different IPs lock the account |
| 2 | Medium | **Forgot-password revealed who is registered**: it answered 500 only when the account existed and the email failed to send. It also had no rate limit, so it could be used to flood an inbox | `forgot-password/route.ts` | Same answer for known and unknown addresses and for send failures (the failure is logged); 3 emails an hour per address, 10 requests an hour per IP | `auth-routes.test.ts` |
| 3 | Medium | **Reset tokens were stored in plaintext** (a database read was an account takeover) and a token was not atomically single-use | `PasswordResetToken` model, `reset-password/route.ts` | Only a SHA-256 hash is stored; the token is found and deleted in one query, so two requests cannot both use it | `auth-routes.test.ts`: the stored document does not contain the token; two simultaneous resets change the password once |
| 4 | Low | The public **contact form had no rate limit** | `contact/route.ts` | 5 messages an hour per IP | `auth-routes.test.ts` |
| 5 | High | **16 vulnerable production dependencies**, 4 critical (Next.js denial of service, Auth.js, Mongoose prototype pollution, next-auth), plus 9 in the realtime server | `npm audit` | Updated (Next.js 16.5, Mongoose, zod, axios, sharp, others); 3 high remain in one chain that cannot be fixed and is documented below | Whole unit suite and the browser tests ran on the new versions; `audit-gate.test.ts` |
| 6 | Medium | **No security headers** from the application: no CSP, HSTS, framing protection or permissions policy | `next.config.ts` | `src/lib/security-headers.ts`, applied to every response | `security-headers.test.ts`; `e2e/headers.spec.ts` loads real pages under the policy and fails on any violation |
| 7 | Low | Errors logged with `console.error` in auth routes (unstructured, no request ID) | the three routes above | Structured logger | covered by the route tests |
| 8 | Medium | **Inline scripts were allowed** by the CSP (`script-src 'unsafe-inline'`), so any markup injection became code execution | `src/lib/security-headers.ts` before this change | Per-request nonce with `'strict-dynamic'` set by `src/proxy.ts` (details below) | `security-headers.test.ts`, `src/proxy.test.ts`; `e2e/headers.spec.ts` checks a fresh nonce per response, no violations on real pages, and that an injected `onerror` handler does not run |
| 9 | Medium | **Uploads, webhooks and token sign-in read the whole request body before checking its size.** The image upload called `formData()` and only then compared the file with 5 MB; no route had a body limit except Nginx's 10 MB, so a direct request to a web container could use memory without limit | `uploads/imgbb`, `worker/application/document`, `auth/login`, the Stripe webhook, the SSLCommerz callbacks, and the JSON routes (`req.json()` has no limit) | `Content-Length` limits per route enforced in `src/proxy.ts` and again inside the six routes that read raw bodies; chunked bodies without a length are refused (411); Nginx lowered to 7 MB | `body-limits.test.ts` (including a test that fails when a new route reads a raw body without the check), `proxy.test.ts`, `uploads/imgbb/route.test.ts` |
| 10 | Low | **`Access-Control-Allow-Origin: *` on every `/api/` response**, including cookie-authenticated routes (the roadmap said "CORS limited to known origins") | the old `src/middleware.ts` | Only the MCP, OpenAPI, health and external-API routes stay open; everything else answers only this site's origin and `CORS_ALLOWED_ORIGINS` | `cors.test.ts`, `proxy.test.ts` |

## Content security policy

Built per request by `src/proxy.ts` (`contentSecurityPolicy()` in `src/lib/security-headers.ts`):

```
default-src 'self'; script-src 'self' 'nonce-<random>' 'strict-dynamic'; style-src 'self' 'unsafe-inline';
img-src 'self' data: blob: https:; font-src 'self' data:; connect-src 'self' <realtime http+ws> https://*.ingest.sentry.io ...;
media-src 'self' blob: https:; worker-src 'self' blob:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none';
report-uri /api/v1/csp-report; report-to csp-endpoint
```

The same response carries `Reporting-Endpoints: csp-endpoint="/api/v1/csp-report"`, which defines the `csp-endpoint` group that `report-to` names.

- **Scripts:** a 16-byte random nonce per request (`generateNonce()`, base64). The proxy puts it in the policy and in an `x-nonce` request header; Next.js reads it from the policy and adds it to its own scripts, and the root layout adds it to the theme script. `'strict-dynamic'` lets those trusted scripts load further chunks, so no host list is needed for scripts. There is no `'unsafe-inline'` for scripts; `'unsafe-eval'` is added in development only. Inline event handlers (`onerror=...`) have no nonce and are blocked.
- **Styles stay permissive** (`'unsafe-inline'`), for the reason in the open-items list: inline `style` attributes cannot carry nonces. This is a deliberate, documented trade, not an oversight.
- **What was checked against the policy** (all by reading the code, plus the browser run below): the realtime socket (`connect-src` has the socket URL and its `ws(s)` twin), Sentry (the SDK ships in the bundle; only `connect-src` for its ingest hosts), the service worker (`worker-src 'self'`; it is a first-party file), Stripe, bKash and SSLCommerz (the app sends the buyer to the provider with a full-page navigation or an HTTP redirect, and the providers send the buyer back with a top-level POST or redirect; neither is governed by `script-src` or `connect-src`; `form-action 'self'` is unchanged), next-intl (server-side only; no scripts), HeroUI and framer-motion (no inline scripts; their inline styles are why styles stay permissive).
- **Two things the browser run found and I fixed:** (1) Zod probes for `new Function` before it builds a fast parser; under a policy without `'unsafe-eval'` the probe is caught but the browser still reports a `securitypolicyviolation` on every page that loads a form schema. Zod is now set to `jitless` in `src/instrumentation-client.ts`, so the browser never tries (browser-side validation parses small objects; the server is unaffected). The old test only matched the words "refused to execute/load/connect/apply", so it never saw this; the new one listens for the `securitypolicyviolation` event itself. (2) `/api/docs` was `force-static`; a prerendered page cannot carry a per-request nonce, so its Next.js scripts were blocked and it stayed on the loading screen. It is now `force-dynamic` (it still contains no scripts of its own).
- **Where the policy is not applied:** the proxy skips `_next/static` and `_next/image` (scripts and pictures, not documents) and `favicon.*`; every other path, including `public/` files and API responses, gets the header.
- **Cost:** pages cannot be cached as static HTML at a CDN (they were not, since the layout reads the language cookie). Prefetches are not excluded from the proxy; they each get a nonce, which costs a few microseconds.
- **Violation reports** (`POST /api/v1/csp-report`, `src/app/api/v1/csp-report/route.ts`, parsing in `src/lib/csp-report.ts`). A browser that supports `report-to` sends an `application/reports+json` array to the endpoint the `Reporting-Endpoints` header names, and ignores `report-uri`; an older one sends one `application/csp-report` object to `report-uri`. The route accepts both (and `application/json`), and:
  - is public, because browsers send reports without cookies or tokens; it is in `docs/security-routes.md` and in the OpenAPI document;
  - refuses a body over **16 KiB** (413, 411 without a length; `body-limits.ts`) and is limited to **60 reports a minute per IP** in Redis (`csp_report` in `rate-limit-config.ts`; it fails open, because blocking reports is harmless and blocking the page is not); over the limit it answers 429 with `Retry-After`, which browsers ignore;
  - validates the body with Zod and answers **204** for every well-formed report (including a report of another type, which is counted as ignored) and **400** for anything else (not JSON, wrong shape, more than 20 reports, wrong content type);
  - stores **nothing**. For each violation it writes one structured warning (`event: "csp_violation"`, directive, disposition, blocked URL, page URL, script URL, line and column) through the logger and adds one to the Prometheus counter `taskhub_csp_violations_total{directive,disposition}`. URLs are cut to scheme, host and path (no query string, fragment or credentials, since a page address can carry a reset token); `data:`, `blob:` and similar are cut to the scheme; the browser's `script-sample` / `sample` (a slice of page source), the original policy, the user agent and the IP are not logged; a directive name that is not a standard one is counted as `other`, so a sender cannot create unlimited metric labels. Tested in `route.test.ts` (both formats, secrets in the query string and sample never reach the log, the 400 cases, 411/413, the limit).
  - What I did not do: no alert rule on the counter, and no dashboard panel; with `style-src 'unsafe-inline'` kept on purpose, reports are about scripts, frames and connections, and extensions injected by users' browsers can produce noise (a report with a `chrome-extension:` source is common on real sites).
- **Not covered:** Trusted Types and `require-trusted-types-for`.

## Request size and CORS

Every place that sets CORS headers or reads a request body (`src/app/api`, the realtime server, Nginx) was read for this review.

**CORS** (before: `*` on everything, set in `middleware.ts`; now `src/lib/cors.ts`, applied by `src/proxy.ts`):

| Where | Policy |
|---|---|
| `/api/mcp`, `/api/openapi`, `/api/health`, `/api/v1/external/*` | `Access-Control-Allow-Origin: *`, no credentials. Meant to be called from other sites with a bearer token or none (MCP clients, API-key callers, probes). |
| Every other `/api/` route | Only this site's own origin (`NEXT_PUBLIC_APP_URL`, `NEXTAUTH_URL`) and the origins in `CORS_ALLOWED_ORIGINS` (comma separated) are echoed back, with `Vary: Origin`. Other origins get no CORS headers, so their browsers refuse to read the answer. A preflight from an unlisted origin gets 204 without them. |
| Any route | `Access-Control-Allow-Credentials` is never sent. The mobile app and servers do not use CORS and are unaffected. |
| Realtime server (`server/index.js`) | Express `cors` and Socket.io both use `ALLOWED_ORIGINS` (localhost:3000, the old Vercel URL, `NEXT_PUBLIC_APP_URL`) with credentials; it was already an exact list. Unchanged. |

If a browser-based client on another origin must call the private routes, add its origin to `CORS_ALLOWED_ORIGINS` on the web container.

**Request size** (`src/lib/body-limits.ts`; every number below is in the code and under test):

| Layer | Limit | Applies to | What happens past it |
|---|---|---|---|
| Nginx (`deploy/nginx/taskhub.conf`) | `client_max_body_size 7m` (was 10m) | everything through the site | Nginx answers 413 before Node sees it |
| Next.js proxy buffering (`experimental.proxyClientMaxBodySize`) | 5 MB (the default is 10 MB) | every request the proxy matches | the buffered copy is cut at the limit (the route would then see a partial body); never reached for a legitimate request, because the checks below refuse earlier |
| `src/proxy.ts`, all `/api/` writes (`POST`, `PUT`, `PATCH`, `DELETE`) | **1 MiB** by `Content-Length` | all JSON routes (the largest legitimate JSON body is a few KiB) | 413 `PAYLOAD_TOO_LARGE`; a malformed length gets 400; a body with `Transfer-Encoding: chunked` and no length gets 411 |
| same | **4.25 MiB** | `/api/v1/uploads/imgbb`, `/api/v1/worker/application/document` | as above. Inside the route the file is also capped at 4 MiB (`MAX_UPLOAD_BYTES`, because Vercel refuses a request over 4.5 MB before our code runs) and checked by its first bytes; see "Pictures" below |
| same | **4 MiB** | `/api/v1/tasks/bulk` (CSV in JSON; the schema allows 2,000,000 characters) | as above |
| the six routes that read a raw body (`uploads/imgbb`, `worker/application/document`, `auth/login`, Stripe webhook, SSLCommerz `ipn` and `success`) | the same numbers, checked again with `rejectOversizedBody` before `formData()` or `text()` | public or pre-authentication endpoints | the same 413/411/400, even if the proxy is bypassed |
| Realtime server | Socket.io `maxHttpBufferSize` **64 KB** (the library default is 1 MB); Express JSON **10 kb** (default 100 kb) | chat messages are at most 2,000 characters and call signaling a few KB; the only HTTP routes are GETs | a larger socket message closes the connection; a larger JSON body gets 413 (`server/test/limits.test.js`) |

**Pictures** (`src/lib/clean-image.ts`, `src/lib/upload-image.ts`). Proof screenshots, task pictures and profile photos all take the same way: the browser sends them to `/api/v1/uploads/imgbb`, never to the picture host itself (the content security policy does not allow it). A photo of a phone is made smaller in the browser first (8 megapixels, 1 for a profile), because the live site takes 4 MB. The server then opens the picture and writes it again, so what becomes public is only the picture: no place, date or camera, nothing hidden behind it, and not the name of the person's file. A small file that would unpack to more than 50 megapixels is refused before it is unpacked. The ID documents of workers take another way, into private storage, with the same limits.

Why `Content-Length` is enough: Node's HTTP parser delivers exactly the declared number of bytes, so a client cannot send more than it declared, and a request with no length is refused. The remaining weakness is slow clients (a client that declares 1 MiB and sends it very slowly, or never finishes its headers); that is Nginx's job, see "Slow clients" below.

Routes that do not read a body are unaffected. The JSON routes validate the content with Zod schemas that have their own field limits; the two upload routes and the bulk CSV are the only places where a large legitimate body exists.

## Slow clients

A slow-loris client opens many connections and sends a header or a body a few bytes at a time, so that each one holds a socket (and, for a body, a buffered request) for as long as Nginx allows. Nginx's defaults are generous (60 seconds for headers and bodies, 75 for keep-alive). Both Nginx files, `deploy/nginx/taskhub.conf` (the VPS) and `docker/nginx/default.conf` (the Docker setup), now set the same values in their `server` block:

| Directive | Value (default) | What it limits | Why this value |
|---|---|---|---|
| `client_header_timeout` | **10 s** (60 s) | Time to receive the whole request header | A browser or the mobile app sends the header in one packet; 10 s still allows a bad mobile connection with a few lost packets. A client that cannot finish a header in 10 s is not worth a socket. |
| `client_body_timeout` | **20 s** (60 s) | The gap between two reads of the request body, not the whole upload | A 6 MiB upload on a slow connection is not cut off while it keeps sending; a client that stops sending for 20 s is. Nginx buffers the body before it passes the request on, so a stalled body never reaches Node. 20 s is double the header limit because a phone can stall for several seconds when it changes network. |
| `send_timeout` | **30 s** (60 s) | The gap between two writes to the client | A client that stops reading our answer (to keep the connection busy) is dropped after 30 s. Long enough for a slow mobile link. |
| `keepalive_timeout` / `keepalive_requests` | **15 s** / **200** (75 s / 1000) | How long an idle connection waits for its next request, and how many requests one connection serves | Browsers reuse a connection within seconds; an idle one for over 15 s mostly costs a socket. 200 requests per connection bounds a single long-lived connection. |
| `reset_timedout_connection` | **on** (off) | Closes a timed-out connection with a reset instead of leaving it in `FIN_WAIT`, so the socket is freed at once | |

What these do not touch: WebSockets on `/socket.io/` (once the connection is upgraded, `proxy_read_timeout 75s` governs it, longer than Socket.io's ping cycle), and the connection limit itself (there is no `limit_conn` or `limit_req`; per-user and per-IP limits live in the app, see `rate-limit-config.ts`).

**Verified here:** both files pass `nginx -t` with `nginx/1.30.9` (the `nginx:stable` image, each file included from a minimal `http` block; the Docker file's `resolve` upstreams parse). I ran the VPS file in that image and sent two incomplete requests over a raw TCP connection: a request line with half a header was closed by Nginx after **10 s**, and a `POST` that declared `Content-Length: 1000` and sent 6 bytes was closed after **20 s**, both with a connection reset. `src/lib/nginx-timeouts.test.ts` keeps the numbers in both files from drifting. **Not verified:** behaviour under a real slow-loris load (many slow connections at once), `send_timeout` and `keepalive_timeout` in practice, and the Docker file's configuration running (only its syntax was checked). With Cloudflare or another proxy in front, the attacker's connection ends at that proxy, and Nginx's limits only protect the hop behind it.

## Container image scan

`.github/workflows/ci.yml` job `image-scan`: builds each of the three images in a matrix (web and worker from the root Dockerfile, `target: web` and `target: worker`; realtime from `server/Dockerfile`; each loaded into the runner's Docker, with the layer cache of the `docker` job), then runs `aquasecurity/trivy-action@v0.36.0` (a full version tag; it pins its own helper action to a commit and installs Trivy v0.70.0) with `severity: HIGH,CRITICAL`, `ignore-unfixed: true` and `exit-code: 1`, so the job fails on any high or critical vulnerability for which a fixed version exists. Accepted findings go in `security/trivy-ignore.yaml` (Trivy's YAML ignore format: `id`, `statement`, `expired_at`); an expired entry stops suppressing the finding. `src/lib/image-scan.test.ts` keeps the settings from drifting (pinned tag, severity, exit code, every entry has a reason and a future expiry). The scan only runs in CI; see the open items for what it found.

CI now also: runs `npm run audit:gate` (fails on any high or critical advisory that is not in `security/audit-allowlist.json` with a reason and a review date; an expired or unused entry also fails), runs a small secret scanner (`npm run secrets:scan`, well-known credential formats over every tracked file), and Dependabot opens weekly update PRs.

## Fixed earlier in the project

These came from earlier work and are described in the README's "Problems found and fixed" table with their tests: coins spendable twice and other ledger races, payments credited without verification, session roles trusted from the client, privacy leaks of emails, socket events without identity checks, the unauthenticated upload proxy, the demo admin's full power, withdrawals without safeguards, missing idempotency, and unlimited sign-in attempts on the web form.

## Open, accepted or not verified

- **The CSP still allows inline styles** (`style-src 'unsafe-inline'`). Scripts are strict (see "Content security policy" below), but React server-renders `style="..."` attributes (HeroUI, framer-motion, Tailwind arbitrary values), nonces cannot be put on attributes, and some libraries add `<style>` tags at runtime without a nonce, so a nonce-only style policy would break layout on most pages. An attacker who can inject markup could restyle a page (hide or overlay a button) but not run code. Fixing it properly means moving every inline style into classes or external CSS; not done.
- **The nonce policy forces dynamic rendering.** Every page is rendered per request (it already was: the root layout reads the language cookie), so no page can be statically cached on a CDN. Partial prerendering is incompatible with nonces and is not used.
- **CORS and request-size limits were reviewed once, by reading the code** (below). `Content-Length` is what the limit checks; there is no load test of oversized bodies, and the slow-client timeouts were tested with one connection each, not under load (see "Slow clients").
- **The `ws` advisory chain is fixed by an override, not by an upstream release.** `socket.io-client` → `engine.io-client` pins `ws` to `~8.21.0`, and the fixed version of CVE-2026-140009 is 8.23.0, so `package.json` has `"overrides": { "ws": "8.23.0" }`. Remove it once `engine.io-client` allows a fixed `ws`. `security/audit-allowlist.json` is empty now (the audit gate fails on an entry that matches nothing). The override was checked by `npm run audit:gate` and the image scan, not by running a socket connection from the Node build (the browser build does not use `ws`).
- **The container image scan was run only by CI, never by me.** CI has an `image-scan` job (Trivy action v0.36.0) that builds each of the three images (web, worker, realtime) and fails on HIGH or CRITICAL vulnerabilities that have a fix. I could not run Trivy here; Docker works, but the sandbox could not run `npm ci` inside the realtime build, so I did not build that image locally. Results from CI: the first web scan found 6 fixed HIGH findings in the Debian base and 35 in npm's own bundled packages, fixed by `apt-get upgrade` and removing npm from the images (the web scan then passed with an empty allow-list). When the matrix was extended, the web and realtime scans passed on the first run, and the worker scan found one HIGH, `ws` 8.21.3 (CVE-2026-140009, fixed in 8.23.0), which the worker image carries through `socket.io-client` → `engine.io-client`; the web image did not report it. It was fixed with the `ws` override above, and the scan's result after the fix is in the pull request's CI run. `security/trivy-ignore.yaml` is empty; any entry needs a reason and an expiry date. Scanning does not cover the VPS, only what is in the image.
- **The secret scanner is narrow.** The repository has a small in-house scanner for ten well-known formats; it finds far fewer kinds of secret than GitHub's or Trivy's.
- **Sessions cannot be revoked one by one.** Sessions and the mobile token are stateless JWTs. A password reset and a Google sign-in that proves an unverified address now sign out everything issued before it (`User.tokensInvalidBefore`, [review 2](security-review-2.md)), but changing a password while signed in does not, and a mobile token lives until it expires.
- **Password policy is a 6-character minimum**, with no breached-password check.
- **CSRF protection relies on `SameSite=Lax` session cookies** and JSON bodies for state-changing API calls; there are no separate CSRF tokens outside Auth.js's own endpoints.
- **Contact messages are stored as sent.** React escapes them where they are shown, but there is no admin page for them yet, so that was not checked.
- **ID documents are stored in MongoDB.** Encryption at rest depends on how the database is hosted (Atlas encrypts at rest), and there is no virus scanning of uploads (images are re-encoded, which removes most payloads, but PDFs are stored as uploaded).
- **Some limits fail open** when Redis is down (chat, submissions, contact), by design, because blocking real users is worse than the risk there; sign-in, sign-up, password reset, withdrawals and AI spend fail closed.
- **GitHub's own secret scanning and push protection** are repository settings that cannot be seen or turned on from the code.
- **Not reviewed:** the mobile app, the VPS, Nginx and TLS configuration, Atlas access rules, and the admin pages' server components beyond their route handlers.
