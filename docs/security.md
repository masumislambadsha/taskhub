# Security

What the assets and attack paths are, what a review of this codebase found, what was fixed (each with the test that proves it), and what is still open. Written by the person who wrote most of the code, so read it as a self-review, not an independent audit or a penetration test.

## How the review was done

1. Every API route (93 of them) was classified by what protects it: [security-routes.md](security-routes.md). A test fails when a route is added without an entry.
2. The routes with no session, admin or signature check were read in full, as were the owner-scoped routes that touch money (task edit and delete, submission approval).
3. Dependencies were audited with `npm audit` in the web app and in the realtime server.
4. Response headers were checked, and the browser tests were run against the result.

Not done: a penetration test, a review of every server component and page, fuzzing, a review of the infrastructure (the VPS, Nginx, Atlas), or a review of the mobile app (a separate repository).

## Threat model

| Asset | Who wants it | Main abuse cases | What stands in the way |
|---|---|---|---|
| **Coins** (the ledger, escrow, withdrawals) | Cheaters, fraud rings, a compromised admin | Spending twice, paying a submission twice, withdrawing more than owned, minting coins through a fake payment, collecting bonuses with many accounts | Double-entry ledger in MongoDB transactions with idempotency keys ([ADR 0002](adr/0002-coin-ledger.md)); payments are credited only after asking the provider; withdrawal confirmation by email, limits, risk scores, admin two-factor step-up; device and payout-number linking ([roadmap 3.2](../ROADMAP.md)); daily earning caps; every admin action audited |
| **Accounts and sessions** | Anyone | Password guessing, credential stuffing, account takeover by reset link, finding who is registered | Login limits (5 per account and 30 per IP in 15 minutes) on the web *and* the mobile endpoint; uniform answers in forgot-password; hashed single-use reset tokens; suspended accounts refused |
| **ID documents** | Anyone, insiders | Reading another person's ID, a leaked link | Private GridFS bucket, never a public URL, 5-minute links bound to one admin, demo admin refused, every view audited, deleted 30 days after a rejection |
| **Admin power** | Attackers, a stolen admin password | Changing roles, approving withdrawals, deleting users | TOTP two-factor per login, step-up for dangerous actions, audit log that the app cannot edit, a read-only demo admin |
| **Chat** | Other users | Reading or sending in someone else's conversation, flooding | Token-verified sockets (identity from the token only), participant checks on every event, conversation must belong to a real task, shared rate limit |
| **Availability** | Anyone | Request floods, memory exhaustion, queue floods | Rate limits in Redis, request size limits, two instances behind Nginx, alerts ([observability](../ROADMAP.md)) |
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

CI now also: runs `npm run audit:gate` (fails on any high or critical advisory that is not in `security/audit-allowlist.json` with a reason and a review date; an expired or unused entry also fails), runs a small secret scanner (`npm run secrets:scan`, well-known credential formats over every tracked file), and Dependabot opens weekly update PRs.

## Fixed earlier in the project

These came from earlier work and are described in the README's "Problems found and fixed" table with their tests: coins spendable twice and other ledger races, payments credited without verification, session roles trusted from the client, privacy leaks of emails, socket events without identity checks, the unauthenticated upload proxy, the demo admin's full power, withdrawals without safeguards, missing idempotency, and unlimited sign-in attempts on the web form.

## Open, accepted or not verified

- **The CSP allows inline scripts and styles** (`'unsafe-inline'`), because Next.js writes small inline bootstrap scripts and nonces are not set up. Everything else in the policy is strict. Moving to nonces is the fix.
- **Three high advisories remain** in `socket.io-client` → `engine.io-client` → `ws`. They concern the Node build of `ws`. The web app uses the client in the browser, where the native WebSocket is used and `ws` is not in the bundle; npm's only suggested fix is a downgrade to 4.2.0. They are in `security/audit-allowlist.json` with a review date (2027-03-01), after which CI fails until someone looks again. Tests and the e2e runner use the Node build, which is development only.
- **No container image scan, and the secret scanner is narrow.** Scanning built images for vulnerabilities was not added (it would need its own allowlist). A first attempt to use the Trivy action failed in CI because the version I pinned did not exist and I could not look up tags, so the repository has a small in-house scanner for ten well-known formats instead; it finds far fewer kinds of secret than GitHub's or Trivy's.
- **Sessions cannot be revoked.** Sessions and the mobile token are stateless JWTs, so a password reset does not sign out other devices, and a mobile token lives until it expires.
- **Password policy is a 6-character minimum**, with no breached-password check.
- **CSRF protection relies on `SameSite=Lax` session cookies** and JSON bodies for state-changing API calls; there are no separate CSRF tokens outside Auth.js's own endpoints.
- **Contact messages are stored as sent.** React escapes them where they are shown, but there is no admin page for them yet, so that was not checked.
- **ID documents are stored in MongoDB.** Encryption at rest depends on how the database is hosted (Atlas encrypts at rest), and there is no virus scanning of uploads (images are re-encoded, which removes most payloads, but PDFs are stored as uploaded).
- **Some limits fail open** when Redis is down (chat, submissions, contact), by design, because blocking real users is worse than the risk there; sign-in, sign-up, password reset, withdrawals and AI spend fail closed.
- **GitHub's own secret scanning and push protection** are repository settings that cannot be seen or turned on from the code.
- **Not reviewed:** the mobile app, the VPS, Nginx and TLS configuration, Atlas access rules, and the admin pages' server components beyond their route handlers.
