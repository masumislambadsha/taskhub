# End-to-end tests

Browser tests with Playwright, in `e2e/`. Run them with:

```bash
npm run test:e2e                 # dev server: first visits compile each page, so it is slower
E2E_BUILD=1 npm run test:e2e     # production build: what CI runs
npm run test:e2e -- chat         # one spec
npm run test:e2e -- --repeat-each=10   # a flakiness check
```

`e2e/run.ts` starts an in-memory MongoDB replica set (transactions need one), the Next.js app on port 3100 and the realtime server on 3101, runs Playwright against them and stops everything. Chromium must be installed (`npx playwright install chromium`); set `E2E_CHROMIUM=/path/to/chromium` to use an existing binary. `E2E_VERBOSE=1` shows the servers' logs.

## What is covered

- `main-flow.spec.ts`: a buyer posts a task (50 coins, 30 held in escrow); a new worker sees the verification banner and is refused on the server until approved; the worker submits proof through the form; the buyer approves; the worker's balance rises by exactly the reward and approving again changes nothing.
- `chat.spec.ts`: two browsers; the message arrives live, the sender sees two blue ticks when the other tab has it open, the other person shows as online, a reply arrives without reloading, and closing the tab shows "Last seen".
- `accounts.spec.ts`: two accounts on one device are not flagged, a third is flagged against the others; the same Gmail inbox (dots, `+tag`) cannot register twice.
- `admin-mfa.spec.ts`: an admin with only a password is sent to the two-factor setup page and the API answers `MFA_SETUP_REQUIRED`; enrolling through the page (manual key, six-digit code, then the recovery codes are shown) opens the admin area; the secret is stored encrypted, not as the key the authenticator holds; a new sign-in is shut out until a valid code is entered, and a wrong code is refused.
- `withdrawal.spec.ts`: a worker requests a withdrawal, confirms it from the emailed link (read from the fake mail service below), an admin approves and then marks it paid; statuses, balances and the worker's notifications are checked.
- `disputes.spec.ts`: two tests. The admin decides for the worker (the held reward is paid from escrow, the buyer's overturned count and the worker's won count rise) and for the buyer (no payout, the slot reopens, the worker's lost count rises). Each person is told in their own words, and deciding twice is refused.
- `rate-limit.spec.ts`: the sixth sign-in attempt is refused with the wait, in English and in Bangla, and the token sign-in API answers 429 with `Retry-After` and a readable message.
- `topup.spec.ts`: a buyer buys 150 coins through the fake Stripe API and the coins arrive exactly once (the app checks the session with the API before crediting, as with the real one).
- `linked-accounts.spec.ts`: three accounts through the real sign-up form in one browser share a device ID, the third is flagged, and an admin bans the group from the fraud screen.
- `auto-approve.spec.ts`: a worker submits, nobody reviews, the buyer's list counts down, and at the end of the window the BullMQ worker approves it: the submission is `approved` by `system`, the worker is paid exactly once (balances, one `submission_payout` ledger transaction with the `approve:<id>` key, one audit entry), the worker and the buyer are each notified once, and a late manual approval is refused. It takes about 1.7 minutes (window 90 s, `E2E_AUTO_APPROVE_AFTER_MS`).
- `inline-jobs.spec.ts`: the same promise without Redis and without a worker, as on the hosted demo ([background-jobs.md](background-jobs.md)). The main stack is such an app. A submission whose 72 hours are over (its date is moved back in the database) is approved by the page views of somebody who is not signed in, and paid once; a second run, started through `/api/cron/jobs` with its secret, does every step and pays nothing again. Needs `E2E_BUILD=1`, takes up to about a minute.
- `linked-accounts.spec.ts` also checks the device cookie: the server's httpOnly `th_device` cookie wins over a different `x-device-id` header, which only serves clients with no cookie.
- `topup-bd.spec.ts`: buyer top-up through the fake bKash and SSLCommerz APIs. bKash: cancelling credits nothing; paying credits 150 coins once (the app executes the payment with "bKash" and checks status, amount and currency) and a repeated callback adds nothing. SSLCommerz: failing credits nothing; paying sends both the IPN and the browser success redirect and credits once; a replayed IPN adds nothing; IPNs for a second, unpaid payment carrying a made-up val_id and another payment's val_id are refused.
- `i18n.spec.ts`: the Bangla pages (public, worker, buyer and admin screens) show Bangla headings and digits; the admin tests sign in with two-factor.

## What is not covered, and shortcuts taken

- Admin two-factor is now ON in the e2e stack, as in production: `adminSignedIn` (in `e2e/helpers.ts`) makes an admin by changing the role in the database, signs in through the form and enrols two-factor through the app's own endpoints. Approving a **worker** is still done in the database (`approveWorker`), not through the admin page. The BullMQ worker is tested in the browser only against the second stack described below; the main stack has no queue and does its background work itself.
- Buyer top-up runs against a fake Stripe API that the runner starts (see below), not the real Stripe; bKash and SSLCommerz run against their own fakes (below). Tasks are created through the API (the form's category dropdown is a HeroUI control that is not driven yet); login, sign-in state, the worker's submission form, the buyer's review and the chat go through the real UI.
- The nightly real Stripe test-mode payment ran against Stripe's test mode for the first time on 23 December 2026 and passed on the third try, after two selector fixes (the hosted page keeps its card form in an Elements iframe, found by accessible name; the Pay button is inside that frame; "Save my information" (Link) is switched off). Stripe changes this page without notice, so a later failure there is most likely a selector again: look at the uploaded report first. `.github/workflows/stripe-nightly.yml` runs `e2e/stripe-real.spec.ts` once a day (and by hand) with the repository secret `STRIPE_TEST_SECRET_KEY`; without the secret it does nothing and ends green. `E2E_REAL_STRIPE=1` plus `E2E_STRIPE_TEST_KEY=sk_test_...` does the same locally (`E2E_BUILD=1 E2E_AUTO_APPROVE=0 npx tsx e2e/run.ts stripe-real`); `e2e/stripe-mode.ts` refuses a live or malformed key before anything starts, and `topup.spec.ts` (fake API) is skipped in that mode.
- The `docker compose` stack is smoke-tested in CI by the `compose-smoke` job (see "The compose stack in CI" below). It is a smoke test, not the Playwright suite: the specs still run against `next start`, not against the compose stack.

## Saved logins (storage state)

`playwright.config.ts` has two projects: `setup` (`e2e/auth.setup.ts`) and `specs`, which depends on it, so `setup` runs first even when you pick one spec or use `-g`. It registers one shared account per role (an approved worker, a buyer with 100,000 coins, an admin who has enrolled two-factor), signs each in through the real sign-in form and saves the cookies to `e2e/.auth/<role>.json` (git-ignored, rewritten every run), with the accounts in `accounts.json`. `signedInAs(browser, role)` in `helpers.ts` opens a context from that file and lands on the dashboard without the sign-in form. It is used only by specs that read pages (`headers.spec.ts`, the Bangla page checks in `i18n.spec.ts`: the buyer and worker dashboards, worker earnings, and the seven admin tests). Specs that change an account (money, withdrawals, disputes, chat, sign-in limits, two-factor) still make unique users with `register` and `signedIn`, and `adminSignedIn` (a new admin with a new two-factor enrolment) is unchanged, because those tests need an account nobody else touched. The sign-in form itself is still exercised by `setup`, `rate-limit.spec.ts`, and every spec that uses `signedIn`.

## The fake bKash and SSLCommerz APIs

`run.ts` starts both next to the fake Stripe (ports web+4 and web+5, `E2E_BKASH_PORT`, `E2E_SSLCOMMERZ_PORT`) and sets the app's existing `BKASH_BASE_URL`, `SSLCOMMERZ_BASE_URL` and credentials to them; no app code changed, because both clients already read those variables (the real sandboxes are used the same way). The fake bKash implements token grant, create payment, execute payment and a page with Confirm and Cancel; execute answers `Completed` only after the buyer confirmed. The fake SSLCommerz implements session init, the validation API (it knows only val_ids it issued), and a page with Pay, Fail and Cancel; paying sends the server-to-server IPN and then returns the browser to the app's success URL by a form POST. What they do not do: signatures, OTP and PIN screens, refunds, partial payments, delayed or out-of-order IPNs, and a mismatching amount (the amount check is covered by unit tests in `src/lib/payments`).

## The compose stack in CI

The `compose-smoke` job in `.github/workflows/ci.yml` runs on every push and pull request. It writes a throwaway `.env` (random `NEXTAUTH_SECRET`, `SOCKET_JWT_SECRET`, `MFA_ENCRYPTION_KEY` and `METRICS_TOKEN` made with `openssl`; no repository secrets, and no Stripe, Resend, AI or payment keys, so those features are off), runs `docker compose up -d --build --wait` on the unmodified `compose.yml` (nginx, web1, web2, realtime1, realtime2, worker, mongo, redis), then `scripts/compose-smoke.sh` against Nginx on port 80, and finally `docker compose down -v` (also when a step fails; on failure it prints `docker compose ps` and the last 100 log lines first). There is no `compose.ci.yml`: nothing needed overriding.

`scripts/compose-smoke.sh` waits up to 180 s for `/api/health/ready` (web, MongoDB and Redis) to answer 200 through Nginx, then checks `/api/health` (`"status":"ok"`), the landing page `/` (200), `GET /api/v1/categories` (reads MongoDB through the web app) and that `/api/metrics` through Nginx is 404. Run it by hand against any running stack with `scripts/compose-smoke.sh` (`BASE_URL` changes the address).

What it does not cover: signing in, any write, Socket.io through Nginx (the `/socket.io/` route is not requested), the worker doing a job (the worker only has to pass its own health check for `--wait` to succeed), failover between the two instances, and the Playwright specs. **Verified:** on a sandbox VM the same sequence (a `.env` like the one the job writes, `docker compose up -d --build --wait`, then the script, then `down -v`) brought all eight services up healthy and the script passed. That needed the sandbox's proxy CA and https apt sources injected into throwaway copies of the Dockerfiles (not committed). The job then passed on GitHub on the pull request that added it (#140), on both the push and pull_request runs, with the stock Dockerfiles. Image layers are not cached between runs, so the job builds the web image (a full `next build`) from nothing each time.

## The auto-approve stack

With `E2E_BUILD=1` (or `E2E_AUTO_APPROVE=1`; `E2E_AUTO_APPROVE=0` turns it off and the spec is skipped) the runner also starts `redis-server` (needs the binary on the path; CI installs it with apt) on port web+11, the BullMQ worker (`src/worker/index.ts`, health port web+12) and a second `next start` on port web+10, all on the same database, with `REDIS_URL` and `AUTO_APPROVE_AFTER_MS=90000`. The main app keeps no `REDIS_URL` and the 72-hour window, so the other specs behave as before (it does its own background work on the same database, at most every 15 minutes; should such a run fall between the end of the window and the worker's job, it approves the submission instead, with the same result); this was checked by the full suite passing with the switch on. It needs the production build because two dev servers cannot share one `.next` folder. The worker's tolerance means the job can fire up to 60 s before the exact time, which the spec allows for. Not done: the stack is not run with the dev server.

## Notes from building them

**Fake services.** `e2e/run.ts` starts two small servers next to the app. A fake Resend API keeps every email in memory (the app is pointed at it with `RESEND_BASE_URL`, so the real email code runs and tests read the mail with `mailTo()`), and a fake Stripe API implements only what buyer top-up uses. The Stripe address is honoured by `src/lib/stripe.ts` only when `E2E_STRIPE_API_URL` is set, the key starts with `sk_test_` and the address is plain-HTTP loopback with a port; a live key can never be redirected (`src/lib/stripe.test.ts`), and the variable is set nowhere except the runner. Their ports default to the web port plus 2 and plus 3 (`E2E_MAIL_PORT`, `E2E_STRIPE_PORT`).

**Ports and base URL.** Set `E2E_WEB_PORT` and `E2E_SOCKET_PORT` to run beside another stack; specs that set cookies read `E2E_BASE_URL` instead of assuming port 3100.

**The runner used to leave servers behind.** It started the app through `npx` and killed only that child, so the `next-server` grandchild kept running with the port and a database that was already gone; the next run's health check then reached that stale server and every request answered 500, or timed out at five minutes. Each service now runs in its own process group and the group is killed (`killTree` in `e2e/run.ts`); two back-to-back runs were checked to work.

Each simulated person gets their own `X-Real-IP`, as real people have, so the per-IP login limit (30 per 15 minutes) is not shared between them; the limits stay switched on. Data is unique per run, so repeats and reruns do not depend on each other.

## Results

(Earlier measurement.) All 12 spec files (43 tests) were run together once against a production build (`E2E_BUILD=1`) on the machine this was written on: 43 passed in 1.9 minutes. That run was not repeated, so there is still no repeat count or CI history for the newer specs. The paragraph below is the earlier measurement of the first three specs.

Run 10 times in a row (`--repeat-each=10`, 30 test runs) against the dev server on the machine this was built on: 30 passed. Against a production build, one run of all three passed. CI runs them once per push; no CI history exists yet, so the "10 in a row in CI" target is not met or measured.

Bugs these tests found while being written, all fixed: the proof-links field of the worker's submission form rendered no input (react-hook-form cannot field-array plain strings), so a worker could not enter the proof the API requires; and presence was not shown after the first message of a new conversation (a stale cached partner list on the realtime server).
