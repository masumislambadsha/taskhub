# ⚡ TaskHub — Micro-Task & Earning Platform

![Next.js](https://img.shields.io/badge/Next.js-16-black)
![TypeScript](https://img.shields.io/badge/TypeScript-5-blue)
![React](https://img.shields.io/badge/React-19-61DAFB)
![Tailwind](https://img.shields.io/badge/Tailwind-4-38B2AC)
![MongoDB](https://img.shields.io/badge/MongoDB-Atlas-47A248)
![Stripe](https://img.shields.io/badge/Stripe-Payment-635BFF)
![Socket.io](https://img.shields.io/badge/Socket.io-Realtime-010101)
![NextAuth](https://img.shields.io/badge/NextAuth-v5-purple)

> A SaaS-style platform connecting Buyers who need small online tasks done with Workers who earn coins by completing them. Features a full coin economy, Stripe payments, real-time Socket.io messaging & notifications, and role-based dashboards — built to demonstrate full-stack architecture.

---

## 🎯 Project Overview

TaskHub is a comprehensive micro-task marketplace where Buyers post tasks (watch a video, write a review, test an app, do research) and Workers earn coins by completing them. Workers and Buyers can communicate directly through a built-in real-time chat system powered by Socket.io — conversations are scoped to tasks, with typing indicators, read receipts, and persistent message history.

The platform runs on a transparent coin economy — Buyers purchase coins to fund tasks, Workers earn coins on approval and cash out via withdrawal requests.

Unlike a basic CRUD app, TaskHub is designed as a SaaS-style platform:

- **3 distinct user roles** with distinct responsibilities and separate dashboards
- **Real-time messaging** — Socket.io direct chat between Workers and Buyers, scoped to tasks, with typing indicators and read receipts
- **Live notifications** — bell icon with unread badge, action routing, and server-side triggers on key events
- **Coin economy with monetization logic** — buy rate vs withdrawal rate spread is the platform's revenue
- **Secure auth** with Google OAuth and email/password via NextAuth v5
- **Payment integration** via Stripe Checkout with webhook verification, plus bKash and SSLCommerz. All three have been tested end to end on the gateways' own test systems, where no real money moves ([docs/e2e.md](docs/e2e.md))
- **Admin panel** with advanced analytics, charts, and full platform management
- **Public leaderboard** showing top earners ranked by approved coins
- **Fully responsive** — mobile, tablet, and desktop layouts throughout

---

## 🧱 Engineering

TaskHub sells coins through Stripe, bKash and SSLCommerz and keeps a coin balance for every user, so most recent work went into making coin flows correct under load, and into tests, monitoring and deployment. This section shows what was found, how it was fixed and how each fix is checked.

### Architecture

TaskHub runs two ways. The hosted setup (Vercel for the web app, Render for chat, MongoDB Atlas, all on free plans) is what the live demo uses. It has no Redis and no worker process, so there the web app does the worker's jobs itself (see "Background jobs on the hosted demo" below). The Docker stack in `compose.yml` and `compose.prod.yml` runs the same code as a small production-like system with two copies of each web service behind Nginx:

```mermaid
flowchart LR
    Browser[Browser]
    Mobile[Mobile app]
    Nginx[Nginx<br/>least_conn, health-aware]
    Web1[web1 Next.js]
    Web2[web2 Next.js]
    RT1[realtime1 Socket.io]
    RT2[realtime2 Socket.io]
    Worker[worker BullMQ]
    Redis[(Redis<br/>queues, rate limits,<br/>presence, socket adapter)]
    Mongo[(MongoDB replica set<br/>ledger, tasks, users)]
    Pay[Stripe / bKash / SSLCommerz]
    AI[Claude API]
    Mon[Prometheus + Grafana<br/>monitoring profile]

    Browser --> Nginx
    Mobile --> Nginx
    Nginx --> Web1
    Nginx --> Web2
    Nginx -->|WebSocket| RT1
    Nginx -->|WebSocket| RT2
    Web1 & Web2 --> Mongo
    Web1 & Web2 --> Redis
    RT1 & RT2 --> Redis
    RT1 & RT2 --> Mongo
    Worker --> Redis
    Worker --> Mongo
    Worker --> AI
    Web1 & Web2 <--> Pay
    Mon -.scrapes.-> Web1 & Web2 & RT1 & RT2 & Worker
```

- **Web (two instances):** Next.js pages and `/api/v1` routes. Stateless: sessions are signed cookies, uploads go to an image host, rate limits and queues are in Redis. Money moves only through the **coin ledger** (double-entry journal in MongoDB transactions with idempotency keys).
- **Realtime (two instances):** Socket.io for chat, typing, read receipts and online status. A Redis adapter makes the two behave as one, so a message sent on one instance reaches a user on the other, and stopping one instance only makes its clients reconnect to the other.
- **Worker:** BullMQ jobs: auto-approving submissions after 72 hours, closing dispute windows, the notification outbox, screenshot fingerprinting for duplicate detection, AI proof checks, task embeddings, trust scores and a 15-minute safety sweep.
- **Background jobs on the hosted demo:** without `REDIS_URL` the web app runs the same steps as the worker (`src/lib/jobs/`), after the response of ordinary page views and once a day from a cron call. A lease in MongoDB allows one run at a time and at most one per 15 minutes. **What differs:** approvals, refunds, webhooks and retries can be up to 15 minutes late, later when nobody visits, and up to a day when nobody comes at all. [docs/background-jobs.md](docs/background-jobs.md) has the list, the limits and the settings, and an optional job (`DEMO_KEEP_TASKS`) that keeps open tasks for the demo worker, paid by the demo buyer.
- **AI is advisory only.** The proof check, task writer and help bot never move money or approve anything; every AI call is budgeted and logged.
- **Not shown:** the mobile app lives in a separate repository.

### Problems found and fixed

| Problem | Fix | How it's proven | PR |
| ------- | --- | --------------- | -- |
| Anyone could pretend to be another user in chat. The chat server trusted a user ID sent by the client, and any socket could join any conversation. | The chat server now checks a signed, short-lived token and only lets the two people in a conversation join, send, type or mark messages read. | Tests for token signing and checking and for the conversation rules (`src/lib/socket-token.test.ts`, `server/test/`), run in CI. | [#2](https://github.com/masumislambadsha/taskhub/pull/2) |
| Any signed-in user could read the chat history of a conversation that had no messages yet. | The history route now checks that the caller is one of the two people in the conversation. It returns 400 for a malformed ID and 403 for anyone else. | Tests for the conversation ID helpers (`src/lib/conversation.test.ts`). | [#4](https://github.com/masumislambadsha/taskhub/pull/4) |
| Payments: a user could get free coins by calling confirm without paying. One SSLCommerz receipt could credit several payments. Two callbacks at once could credit twice. bKash merchant tokens were handed to anyone who asked, and some payment routes needed no login. A failed-payment redirect could block someone else's payment. | One function, `creditPayment`, is the only place that adds purchased coins. It checks the provider's answer, the amount and the currency, and credits once inside a transaction. Unique indexes stop a receipt from being used twice. The unsafe bKash and SSLCommerz routes were deleted, and the SSLCommerz fail route now only redirects. | `src/lib/payments/*.test.ts`. Ten concurrent credits for one payment give one credit. Reused receipts, wrong amounts and the fail route are covered too. | [#5](https://github.com/masumislambadsha/taskhub/pull/5) |
| Coins could be spent twice, a buyer could raise a task's payout and then delete the task for a bigger refund, a submission could be paid twice, withdrawals could be overdrawn, and a double sign-up gave two bonuses. There was no coin history. | A double-entry coin ledger. Every coin movement is one journal entry, written in the same transaction as the balance change. Buyers and workers see their recent coin activity on the coins and earnings pages. See [ADR 0002](docs/adr/0002-coin-ledger.md). | `src/lib/ledger/**/*.test.ts`. 20 parallel task creations from a buyer who can afford 2 give exactly 2. The tests also cover 10 parallel approvals, parallel withdrawals, the payout edit and double sign-up. A randomized test checks the ledger rules after every step. | [#8](https://github.com/masumislambadsha/taskhub/pull/8) |
| Every bKash payment asked bKash for two new tokens. | The bKash grant token is reused for 50 minutes and shared by all serverless instances through one MongoDB document. A 401 from bKash clears it and the request is retried once. | 7 tests in `src/lib/bkash.test.ts`: reuse, expiry at 50 minutes, a second instance, concurrent calls, one retry on a 401, and a failing token store. | [#9](https://github.com/masumislambadsha/taskhub/pull/9) |
| Two workers could take the last task slot at once, and one worker could submit twice at once. A task ID that was not a valid ObjectId was passed into the query. | `submitWork` takes the slot with a conditional update inside one transaction, and the route refuses a task ID that is not an ObjectId. | `src/lib/ledger/flows/submissions.test.ts`. 10 parallel submissions on 5 slots give exactly 5. One worker submitting 5 times at once gets 1. Bad IDs are refused. | [#10](https://github.com/masumislambadsha/taskhub/pull/10) |
| Lint errors were ignored in CI. | The lint errors were fixed without turning rules off, and the CI lint step now fails the build on errors. | `npm run lint` reports 0 errors (19 warnings remain). The CI Lint step runs before the tests. | [#11](https://github.com/masumislambadsha/taskhub/pull/11) |
| The public demo's admin login (`admin@taskhub.com`, shown on the login page) gave anyone full admin power: delete users, change roles, approve withdrawals, confirm unpaid payments (which mints coins) and read every user's email. The user update route also saved any `role` or `status` text, and an admin could change or delete their own account. | A separate read-only `demo_admin` role. The demo button signs in as it. It can open every admin page and read, but every POST, PUT, PATCH and DELETE gets a 403 "Demo admin is read-only", and the action buttons are disabled with a banner on top. Other users' emails are masked for it, in the API and in the pages that read the database. The user update route accepts only the four roles and two statuses and refuses changes to your own role or status or deleting yourself. The seed adds a real admin, `owner@taskhub.com`. Other places leaked private data too: the public leaderboard and task APIs returned every worker's and buyer's email, any buyer could list all withdrawals with worker emails and payout account numbers, and a buyer could read the emails of workers who submitted to their tasks. Those responses now leave the email out (the owner of a task still sees their own), the withdrawals list is for workers (their own) and admin roles only, and a demo admin sees payout account numbers masked as well (`017•••••678`). | Unit tests for the role helpers and `maskEmail` (`src/lib/roles.test.ts`, `src/lib/privacy.test.ts`) and route tests for the admin users, payments, withdrawals, ledger and debug routes (`src/lib/admin-routes.test.ts`). Route tests for the leaderboard, task, withdrawal and submission responses (`src/lib/privacy-routes.test.ts`). | [#14](https://github.com/masumislambadsha/taskhub/pull/14) |
| The mobile sign-in endpoint had no rate limit (only the web form had), forgot-password revealed which emails are registered and could flood an inbox, and reset tokens were stored in plaintext and not atomically single-use. | The mobile endpoint uses the same limiter as the web form, forgot-password answers identically and is limited, tokens are stored as SHA-256 hashes and deleted by the query that finds them. See [docs/security.md](docs/security.md). | `src/lib/auth-routes.test.ts` (rate limit across IPs, uniform answers, hash-only storage, two simultaneous resets change the password once). | [#42](https://github.com/masumislambadsha/taskhub/pull/42) |
| 16 vulnerable production dependencies, 4 of them critical (Next.js, Auth.js, Mongoose), and no security headers. | Dependencies updated and re-tested; a CI gate fails on any new high or critical advisory (one unfixable chain is allow-listed with a review date); CSP, HSTS, framing and referrer headers on every response. | `audit-gate.test.ts`, `security-headers.test.ts`, and a browser test that loads real pages under the policy and fails on any violation. | [#42](https://github.com/masumislambadsha/taskhub/pull/42) |
| A worker could not enter the proof link the API requires (the proof-links field rendered no input), and online status was missing after the first message of a new conversation. Both were found by writing browser tests. | The links field is plain controlled inputs; the realtime server remembers a partner learned from its own first message. | `e2e/main-flow.spec.ts` and `e2e/chat.spec.ts` (30 of 30 runs passed over 10 repeats), plus a realtime test for the first-message case. | [#41](https://github.com/masumislambadsha/taskhub/pull/41) |
| Setting `AUTO_APPROVE_AFTER_MS=` (empty, as copied from `.env.example`) meant 0 ms: every submission was approved by the worker within a second. | An empty or blank value now means "not set" and uses the default (72 hours; same for `DISPUTE_WINDOW_MS`). | `src/lib/env-durations.test.ts`. Found by the load test, where the approvals came back as 404. | [#114](https://github.com/masumislambadsha/taskhub/pull/114) |
| After a container was recreated, the local Nginx kept sending traffic to its old IP, which another container could own (web requests reached a realtime container and got 404). | `resolve` and Docker's DNS in the upstream blocks of `docker/nginx/default.conf`. | Recreating a container under a new IP and sending traffic through Nginx; 0 refused connections (`docs/chaos.md`). | [#114](https://github.com/masumislambadsha/taskhub/pull/114) |
| Every public task list request also counted all matching tasks (a scan for a text search): most of MongoDB's CPU in the load test. | The page and total are cached in Redis for 15 s, shared by the web instances (`src/lib/response-cache.ts`, `TASK_LIST_CACHE_SECONDS`). | k6 browse, 2 web containers: highest passing level 380 to 589 requests/s, p95 at 350 VUs 455 ms to 32 ms, MongoDB CPU 104% to 6% (sandbox VM, [docs/local-measurements.md](docs/local-measurements.md)); `src/lib/response-cache.test.ts`. | [#114](https://github.com/masumislambadsha/taskhub/pull/114) |
| `restore-mongo.sh` restored 0 documents and exited 0 when `RESTORE_URI` named a database, so the documented restore drill checked an empty database. | The script maps the archive's database onto the one in `RESTORE_URI` and fails if nothing was restored. | The restore drill (353,702 documents restored, reconcile ok, counts equal) and `src/lib/backup-scripts.test.ts`. | [#114](https://github.com/masumislambadsha/taskhub/pull/114) |
| A realtime instance going down left its clients waiting about 21 s for a reconnect (Nginx waited 60 s for the dead instance, clients give up after 20 s); 20% of the messages sent meanwhile were not saved. | `proxy_connect_timeout 2s` on `/socket.io/`. | 40 chat clients, instance stopped: median reconnect 21.6 s to 3.6 s, messages saved 1,888 to 2,320 of 2,360 ([docs/chaos.md](docs/chaos.md)). | [#114](https://github.com/masumislambadsha/taskhub/pull/114) |
| Every task list, filter and leaderboard query read the whole collection (the tasks collection had no indexes). | Six indexes chosen from `explain` output. | `npm run perf:explain`: for example the task list from 34.8 ms and 100,000 documents examined to 1.3 ms and 12, on 100,000 tasks. See [docs/performance.md](docs/performance.md). | [#31](https://github.com/masumislambadsha/taskhub/pull/31) |
| On Vercel every new server created all collections and indexes again while the first visitor waited (39 to 62 extra database commands). | The deployment does it once, before the new version goes live (`npm run db:indexes`). It also removes old unique indexes that refuse new data. | `src/lib/db-indexes.test.ts`. Counted before and after in [docs/performance.md](docs/performance.md#what-a-server-start-costs). | [#213](https://github.com/masumislambadsha/taskhub/pull/213) |

### Testing

- **Count:** on 24 December 2026 CI ran 1,768 tests of the web app and the worker in 154 files (`npm test`), 65 tests of the realtime server (`cd server && npm test`) and 79 browser tests (`npm run test:e2e`), and all passed. 5 more browser tests pay on the gateways' own test systems and are not part of that run: Stripe's runs every day on GitHub, those of bKash and SSLCommerz have run from a development machine. Tests that need Redis are skipped without `TEST_REDIS_URL`; CI sets it.
- **Real database:** integration tests run against a real MongoDB replica set started by `mongodb-memory-server`, shared by all test files in a run, so transactions behave as they do on Atlas. Set `MONGODB_TEST_URI` to use an existing database. Redis-backed tests use `TEST_REDIS_URL`.
- **Concurrency tests:** the money flows are tested with parallel calls: credits, task creation, approvals, withdrawals, deletes, sign-ups, submissions, two submissions racing a daily cap, two admins deciding one application, two requests using one reset token. The tests check how many succeed and that the totals still add up.
- **Randomized ledger test:** `src/lib/ledger/invariants.test.ts` runs seeded random sequences of coin operations, appeals and decisions and checks after each step that balances match the journal. A failing run prints its seed.
- **End to end:** Playwright drives the real app, the realtime server and a MongoDB replica set: the money path (post, submit, approve, balances move once), chat between two browsers, multiple accounts, and security headers. See [docs/e2e.md](docs/e2e.md).
- **Guards that fail when code and documents disagree:** a test fails when an API route is not in the security checklist or the OpenAPI document, when `docs/openapi.json` is stale, or when a dependency advisory appears without an entry in the audit allowlist.
- **Run them:**

```bash
npm test                      # web app unit and integration tests
cd server && npm test         # realtime server
E2E_BUILD=1 npm run test:e2e  # browser tests against a production build (npx playwright install chromium first)
npm run typecheck && npm run lint
npm run audit:gate            # dependency advisories (CI runs this)
npm run perf:explain          # query timings on a large seeded dataset
npm run db:indexes            # give the database in MONGODB_URI the indexes the code needs (every Vercel deployment runs it)
```

### Numbers, and what has not been measured

| Measured | Result |
|---|---|
| Query speed on 100,000 tasks, 300,000 submissions ([docs/performance.md](docs/performance.md)) | task list 34.8 ms to 1.3 ms; a buyer's review queue about 85 ms to 0.8 ms; leaderboard stats 66 ms to 1.9 ms |
| Browser tests | 30 of 30 passed over 10 repeats on the dev server; all passed on a production build and in CI |
| Vulnerable production dependencies | 16 (4 critical) to 3 high in one documented, allow-listed chain |
| Demo data (`npm run demo:seed`) | 5 accounts, 6 tasks and 13 submissions made through the real ledger flows; a test runs the ledger reconcile after seeding and after a reset and it reports no mismatch (generated sample data, not usage figures) |
| README screenshots | 6 PNGs at 2x (2880x1800) from a production build with the demo data, 75 to 122 KB each |
| Duplicate-screenshot detection | on 15 matching and 15 different generated screenshots, copies were 0 to 6 bits apart and different ones at least 12; generated images, not real screenshots |
| Load: browse (k6, 10,000 tasks, 2 web containers of 1 CPU) | **highest passing level 589 requests/s, p95 32 ms, 0.00% errors** with the 15 s list cache; 380 requests/s before it (1 container: 327 and 225). measured on a shared sandbox VM with 4 CPUs and 15.7 GB RAM, not on the target VPS ([details](docs/local-measurements.md)) |
| Load: work (100 workers, 10 buyers, 2,500 submissions and approvals through the ledger) | 37 requests/s at submit p95 464 ms and approve p95 337 ms, 0.00% errors; at 53 requests/s p95 1.6 s and 1.1 s (MongoDB at 98% CPU). measured on a shared sandbox VM with 4 CPUs and 15.7 GB RAM, not on the target VPS |
| Load: chat (Artillery, 340 virtual users) | about 74 messages/s through Nginx, 0 failed users, 6,366 of 6,800 messages saved (the rest hit the per-user limit); no latency number. measured on a shared sandbox VM with 4 CPUs and 15.7 GB RAM, not on the target VPS |
| Failure tests ([docs/chaos.md](docs/chaos.md)) | web, Redis, MongoDB restart, MongoDB pause, worker: 0 to 3 failed requests of about 5,800 each; a forced MongoDB step-down: 1.8% failed (13.6% with `directConnection`); **ledger reconcile ok after every run, no coin lost or doubled**. measured on a shared sandbox VM with 4 CPUs and 15.7 GB RAM, not on the target VPS |
| Rolling restart with `deploy/deploy.sh` under load | **not zero-downtime: 0.33% and 0.79% of requests failed (all 502 on writes) in two runs**, reconcile ok. measured on a shared sandbox VM with 4 CPUs and 15.7 GB RAM, not on the target VPS |
| Backup and restore drill | 353,702 documents (187 MB): backup 1.5 s, restore 5.9 s, reconcile ok on the restored copy; found and fixed a restore script that restored nothing. Local, stand-in `aws`, no real bucket |
| Lighthouse 13.8.0 ([docs/lighthouse.md](docs/lighthouse.md)) | **lab data, shared 4-vCPU sandbox VM, Lighthouse 13.8.0, median of 3, local production build, no CDN.** Accessibility 100 on 7 of 9 pages and 96 on the other 2 (after fixing contrast, headings, landmarks and link names; 89 to 96 before), best practices and SEO 100 on all 9. Performance on desktop 94 to 100 (signed-in worker dashboard 76, CLS 0.48); on mobile with Lighthouse's simulated slow 4G: 65 to 97 on most pages but **74 on the landing page (TBT 1,119 ms), 70 on a task page (LCP 5.8 s) and 39 on the worker dashboard (CLS 0.92)**: no target claimed. A second round ([docs/lighthouse.md](docs/lighthouse.md), same method, 54 more runs) **fixed the layout shift** (worker dashboard CLS 0.92 to 0.00 on mobile and 0.48 to 0.00 on desktop, buyer 0.10 to 0.00; reserved card heights) and made the signed-in dashboards 68 and 74 on mobile, but **did not fix mobile LCP** (about 5.8 s on the task page and the dashboards, cause found: a late client-fetched text block and the Suspense reveal; the task page is bimodal, 1.0 s or 5.8 s run to run) and the landing page measured **44** on mobile in that series because of a bimodal mode (TBT 4.2 s). A follow-up ([landing regression investigation](docs/lighthouse.md#landing-regression-investigation)) found the cause (GSAP measuring elements that were still hidden inside the streamed page, about 100 forced style recalculations in one 1.9 s task), showed it was **not** introduced by that branch (it occurs in 18 of 59 runs on the commit before it, 14 of 34 on it) and fixed it: 0 of 24 runs with the fix hit it (lab data, shared 4-vCPU sandbox VM, Lighthouse 13.8.0, local production build); the landing page's other mobile mode (LCP 5.8 s, score about 70) remains. `robots.txt` and `sitemap.xml` now exist, so the signed-in dashboards score 63 on Lighthouse SEO (disallowed on purpose). Chromium's own installability check on the production build: no errors, service worker active, 3 icons. |
| OWASP ZAP 2.17.1 baseline and API scans ([docs/zap-scan.md](docs/zap-scan.md)) | automated scanner against a local production build, unauthenticated, **not a penetration test**: 0 fails; baseline 4 warnings left and API scan 2 warnings left, every alert triaged. Found and fixed: `X-Powered-By` header, credentials in the URL when a form is submitted before the script loads, three ways to make the task list answer 500 (regex, sort and NUL byte in query parameters), a language cookie without `HttpOnly`. Left: CSP `img-src https:` and `style-src 'unsafe-inline'` (on purpose / known), and false positives explained in the document |
| Grafana dashboard under load | real screenshot, [docs/screenshots/grafana-under-load.png](docs/screenshots/grafana-under-load.png) |

**The load, failure, rolling-restart and restore numbers above were all taken on one shared sandbox VM (4 CPUs, 15.7 GB RAM, the load generators on the same machine), single runs, not repeated. They are not production numbers and none of the ROADMAP's production targets is claimed.** **Not done:** the real VPS, TLS, the domain, the uptime monitor and the old-URL redirect; a zero-downtime rolling restart (writes in flight are dropped); a run with a real bucket; a MongoDB network-delay test; OpenTelemetry traces viewed in Sentry. **Not measured, so no number is claimed:** chat message latency, the AI proof check and help bot accuracy (they need an API key and real labelled data), semantic search quality with a real embeddings model, Lighthouse scores on a deployed site (only a local build was measured), and anything from a human security tester. There is no demo video yet, and nobody has followed the "run locally" steps from scratch to time them. `ROADMAP.md` says the same for each item.

### Demo accounts and screenshots

`npm run demo:seed` creates clearly labelled demo accounts (all `@demo.taskhub.local`): a read-only admin (`demo-admin@`, role `demo_admin`), a buyer (`demo-buyer@`) and three approved workers (`demo-worker@`, `demo-worker2@`, `demo-worker3@`), with a coin purchase, six tasks and 13 submissions (approved, pending and rejected) created through the real flows, so every balance reconciles. It is safe to run twice. The passwords are not in the code: set `DEMO_ADMIN_PASSWORD`, `DEMO_BUYER_PASSWORD` and `DEMO_WORKER_PASSWORD` (example values are in `.env.example`).

`npm run demo:reset` deletes only the demo accounts' data (the accounts and what belongs to them) and seeds it again. Both scripts refuse to run unless `DEMO_MODE=1` and the database name in `MONGODB_URI` contains "demo" (for example `.../taskhub_demo`). If a real account has taken part in a demo task, the reset stops and deletes nothing. The reset removes the demo's rows from the append-only journal through the driver and takes their effect out of the system accounts in the same transaction; this is the one place that does so, and it is guarded as above. `.github/workflows/demo-reset.yml` runs the reset nightly against the `DEMO_MONGODB_URI` secret, and does nothing until that secret exists. Admin access stays read-only and is meant to be shown in the video, not given to the public.

`npm run demo:screenshots` rebuilds the screenshots below: it starts a throwaway in-memory database, seeds the demo into it, builds the app and takes the pictures in Chromium (needs Chromium for Playwright).

| | |
|---|---|
| ![Landing page](docs/screenshots/landing.png) | ![Public task list](docs/screenshots/task-list.png) |
| Landing page (the sample dashboard and the "trusted by" names are decorative, not real customers) | Public task list with the six demo tasks |
| ![Worker dashboard](docs/screenshots/worker-dashboard.png) | ![Worker dashboard in Bangla](docs/screenshots/worker-dashboard-bn.png) |
| Worker dashboard | The same page in Bangla (some trust-card sentences are still English: they come from the server) |
| ![Buyer dashboard](docs/screenshots/buyer-dashboard.png) | ![Admin dashboard](docs/screenshots/admin-dashboard.png) |
| Buyer dashboard | Admin dashboard, signed in as the read-only demo admin |

### Demo

![TaskHub demo, an 8x speed preview](docs/demo/taskhub-demo-preview.gif)

[Watch the full recording (MP4, 2 min 59 s, 2.7 MB)](docs/demo/taskhub-demo.mp4). The tour: the landing page and the switch to Bangla; a buyer signs in and posts a task through the real form; a worker finds it and submits proof; the buyer approves and the balances change; a short look at the read-only demo admin (Support and AI spend); and the chat with the voice and video call buttons.

**What this is, honestly:** a scripted screen recording of the app running on a local machine with the demo data, driven by Playwright in Chromium with on-screen captions. It is not a live deployment and it has no narration. Every screen and number in it comes from the running app (the captions' balances are read from the database at that moment); nothing is mocked. How it works and the scene list: [docs/demo-video.md](docs/demo-video.md).

Regenerate it (needs Chromium for Playwright and `ffmpeg`; the production build comes first and is the longest step):

```bash
npm run demo:video
```

### Operations

- **Health checks:** `GET /api/health` answers while the process is up. `GET /api/health/ready` checks MongoDB, and Redis when `REDIS_URL` is set, and returns 503 if a check fails. Both report a version taken from the deploy commit SHA, and the responses never include error details.
- **Logs:** structured JSON logs with pino. Route handlers log one line per request with a request ID, which comes from the `x-request-id` header (set by Nginx) or is generated, and is returned in the response. Passwords, tokens and cookies are redacted.
- **Metrics and alerts:** web, realtime and worker expose Prometheus metrics (request rates and latency, sockets, queue depth and age, ledger transactions); `compose.monitoring.yml` adds Prometheus, Alertmanager and Grafana with a committed dashboard and alert rules. The monitoring stack was started and the dashboard screenshotted under load on a sandbox VM ([docs/local-measurements.md](docs/local-measurements.md)); traces are not done.
- **Errors:** Sentry is set up for the web app, the background worker and the chat server. It does nothing when no DSN is set.
- **CI** (`.github/workflows/ci.yml`): lint (errors fail the build), typecheck, a dependency audit gate and a secret scan, web tests (with Redis), web build, worker bundle, realtime server tests, a separate job that runs the Playwright browser tests against a production build, and Docker builds of the web, worker and realtime images. On `main`, an optional job pushes the images to Docker Hub and deploys over SSH; it stays off until the repository secrets are set. Dependabot opens weekly update PRs.
- **Ledger reconcile:** `npm run ledger:reconcile`, or the admin route `GET /api/v1/admin/ledger/reconcile`, recomputes every balance from the journal and compares it with the stored balance. It also checks that the journal adds up to zero and that no user or task escrow is negative. It returns IDs and amounts only. The same check runs once a day; the admin page `/admin/ledger` shows its result, and the admin dashboard warns when the books do not match or when no check ran for two days.

### Design docs

- [ADR 0001: VPS deployment](docs/adr/0001-vps-deployment.md)
- [Deploy to one Ubuntu VPS with Docker Compose and Let's Encrypt](docs/deploy.md) (the self-contained layout; not run on a real server)
- [ADR 0002: Coin ledger](docs/adr/0002-coin-ledger.md)
- [ADR 0003: Holding a rejected reward in escrow](docs/adr/0003-rejection-hold.md)
- [ADR 0004: Rate limits](docs/adr/0004-rate-limits.md)
- [ADR 0005: Two realtime instances joined by Redis](docs/adr/0005-realtime-instances.md)
- [ADR 0006: The trust score is rules, not a model](docs/adr/0006-trust-score-rules.md)
- [Background jobs, with and without a worker process](docs/background-jobs.md)
- [Semantic search and the help bot](docs/vector-search.md)
- [Streaming the help answer](docs/help-streaming.md)
- [End-to-end tests](docs/e2e.md)
- [API reference](docs/openapi.json): an OpenAPI 3.1 description of every operation outside the admin routes, generated from the routes' Zod schemas and served at `/api/docs` (page) and `/api/openapi` (JSON); a test fails when a route is added without being documented
- [Public API and webhooks](docs/public-api.md), and the [MCP server](docs/mcp.md): a buyer's own programs and AI assistants post tasks and review work with an API key
- [Admin API guide](docs/admin-api.md): how the internal `/api/v1/admin/*` routes are authenticated (admin role, two-factor, 15-minute step-up, read-only demo admin) and audited, with curl examples; the full reference is `docs/openapi-admin.json` (not served by the app), and a test fails when a route, its guard or `docs/security-routes.md` disagrees with it
- [Security](docs/security.md): threat model, a review of every API route ([checklist](docs/security-routes.md)), what was found and fixed with tests, and what is still open
- [Query performance](docs/performance.md): explain results before and after adding indexes (task list 34.8 ms to 1.3 ms, review queues about 85 ms to under 1 ms, on 100,000 tasks and 300,000 submissions)
- [Measurements on a sandbox VM](docs/local-measurements.md): load tests (k6, Artillery), the dashboard under load, the backup and restore drill, and how to reproduce them with registry mirrors
- [Failure tests and the rolling restart](docs/chaos.md): what was stopped, killed, paused and restarted, and what was observed
- [ROADMAP](ROADMAP.md)

---

## ✨ Key Features

### For Workers:

- 🔍 Browse and filter tasks by keyword, payout amount, category, and deadline
- 📝 Submit proof: a description with a picture, links or both
- 📊 Track all submissions by status — pending, approved, rejected — with paginated history
- ⚖️ Appeal a rejection within 3 days: the reward stays held until an admin has decided
- 💰 View available coin balance, pending clearance coins, and lifetime earnings in USD
- 🏧 Request withdrawals once balance hits 200 coins minimum (≈ $10 USD)
- 📈 Personal earnings portal with full transaction history (earnings + withdrawals combined)
- 💬 Direct real-time messaging with Buyers, linked to specific tasks
- 🔔 Live notification bell with unread count — get notified on approvals, rejections, and withdrawal status
- 🏆 Appear on the public leaderboard ranked by total approved coins
- 👤 Profile page with stats, badges, and submission history
- ⚙️ Settings page for account preferences

### For Buyers:

- 📋 Create tasks with title, description, category, required worker count, coin payout per worker, deadline, submission instructions, and task image
- 💡 Automatic coin deduction on task creation — total cost = requiredWorkers × payableAmount
- 👀 Review worker submissions one by one — view full proof details, links, and images
- ✅ Approve submissions to credit worker coins instantly
- ❌ Reject submissions with a reason: the reward stays held while the worker can appeal, then the slot opens again
- 📊 Dashboard with task activity chart (7-day bar chart), approval rate, and submission breakdown
- 🪙 Purchase coins via Stripe, bKash, or SSLCommerz with 4 package tiers
- 📜 Full payment history with gateway, coins, amount, and transaction ID
- 💬 Direct real-time messaging with Workers, linked to task context
- 🔔 Notifications for new submissions and platform events
- ✏️ Edit a task after posting it: texts, reward, number of workers and deadline. The difference in cost is charged or refunded
- 📦 Create many tasks at once from a CSV file
- 🗑️ Delete a task early with automatic coin refund for unfilled slots
- 🔑 API keys and signed webhooks on a page of their own, so a buyer's own programs can post tasks and review work; the same key connects an AI assistant through the MCP server

### For Admins:

- 👥 Manage all users — view, update roles, suspend/activate, delete accounts
- 📋 Manage all tasks — view details, block fraudulent or inappropriate tasks
- ⚖️ Decide appeals with the task, the proof, the AI check and both sides on one screen. New rejections of a buyer who is often overturned arrive there without an appeal
- 📬 Process withdrawal requests — approve (deducts worker coins) or reject with notification
- 💵 View all platform payments with gateway breakdown and transaction details
- 📊 Advanced analytics dashboard with date range filtering (7d, 30d, 90d, custom)
- 📈 Revenue trend line chart, task volume bar chart, category split donut chart
- 🔁 Submission funnel visualization (submitted → approved → rejected → pending)
- 💳 Payment gateway breakdown showing revenue split across Stripe, bKash, SSLCommerz
- 🏆 Top workers by earnings in selected period
- 🧾 Recent payments feed with user, gateway, coins, and amount
- 🗂️ Category management
- 📋 Activity log for platform-wide event tracking
- 🩺 Platform health panel — coin circulation, pending withdrawals, pending submissions

---

## Run locally with Docker

Needs Docker with Compose v2.

1. Copy the env file and fill in the secrets you need (at least `NEXTAUTH_SECRET`):

   ```bash
   cp .env.example .env
   ```

2. Build and start everything (Nginx, web, realtime, worker, MongoDB, Redis):

   ```bash
   docker compose up -d --build --wait
   ```

3. Open http://localhost. Health checks: `/api/health` (liveness) and `/api/health/ready` (MongoDB and Redis).

4. To load development data, publish the database ports with the dev override and run the seed script from your machine:

   ```bash
   docker compose -f compose.yml -f compose.dev.yml up -d --wait mongo redis
   MONGODB_URI="mongodb://localhost:27017/taskhub?directConnection=true" npm run seed
   ```

   The seed creates `admin@seed.taskhub.local`, `buyer1@` to `buyer3@` and `worker1@` to `worker10@` (same domain), all with the dev password `TaskHub-dev-1234` (override with `SEED_PASSWORD`). It refuses to run against a non-local database or in production.

Stop with `docker compose down` (add `-v` to also delete the database and Redis volumes).

## Deploy to a VPS

The VPS setup runs from prebuilt Docker Hub images on a VPS with Nginx on the host, HTTPS from certbot and an SSH deploy job in GitHub Actions. It stays off until the GitHub secrets are added. The full runbook (setup, secrets, first deploy, rollback, switch-over from Vercel and Render) is in [deploy/README.md](deploy/README.md).

---

## 🛠️ Tech Stack

### Frontend:

- **Framework**: Next.js 16 (App Router, Server Components, Route Handlers)
- **Language**: TypeScript (strict mode throughout)
- **Styling**: Tailwind CSS v4 + DaisyUI component library
- **State Management**: TanStack Query v5 (server/async state) + Redux Toolkit (UI state — sidebar, notification panel, modals)
- **Forms**: React Hook Form + Zod validation (client and server)
- **Animations**: Framer Motion (sidebar slide, page transitions) + GSAP (homepage scroll animations) + Lenis (smooth scroll)
- **Charts**: Recharts (revenue line chart in admin analytics)
- **Real-time**: Socket.io client (`socket.io-client`)
- **Notifications**: React Hot Toast + SweetAlert2 (confirmation dialogs)
- **Marquee**: react-fast-marquee (trusted brands section on homepage)
- **HTTP client**: Axios

### Backend:

- **Database**: MongoDB Atlas + Mongoose ODM
- **Authentication**: NextAuth.js v5 beta — Credentials provider (email/password) + Google OAuth
- **Session**: JWT sessions with custom callbacks to embed `id`, `role`, `coins` into session
- **Payment**: Stripe Checkout Sessions + Stripe Webhooks, bKash and SSLCommerz. Every gateway credits coins through one function (see Payment Flow)
- **Coin ledger**: double-entry journal in MongoDB transactions, with an admin page for the balances, every movement, and corrections with a reason (see Coin Economy)
- **File Upload**: imgBB API through our own server, which checks every picture and drops its hidden data (`sharp`)
- **Email**: Resend
- **Real-time server**: Separate Express + Socket.io server (deployed on Render), authenticated with short-lived signed tokens
- **Logging and errors**: pino structured logs, Sentry
- **Background worker**: a small Node process (`src/worker`) built as its own Docker image
- **API**: Next.js Route Handlers under `/api/v1/`
- **Password hashing**: bcryptjs

### Dev & Tooling:

- ESLint (Next.js config), blocking in CI
- TypeScript strict mode
- Vitest + `mongodb-memory-server` (web app), Node test runner (chat server)
- Docker and Docker Compose, GitHub Actions CI
- Vercel deployment (frontend)
- Render deployment (Socket.io server)
- Optional VPS deployment from Docker Hub images

---

## 📁 Project Structure

```
taskhub/
├── src/
│   ├── app/
│   │   ├── (public)/
│   │   │   ├── page.tsx                        # Homepage (server component)
│   │   │   ├── tasks/page.tsx                  # Public task listing teaser
│   │   │   ├── leaderboard/page.tsx            # Top earners leaderboard
│   │   │   ├── how-it-works/page.tsx           # Platform explainer
│   │   │   ├── about/page.tsx
│   │   │   ├── faq/page.tsx
│   │   │   ├── terms/page.tsx
│   │   │   ├── privacy/page.tsx
│   │   │   ├── support/page.tsx
│   │   │   └── layout.tsx                      # Public layout (Navbar + Footer)
│   │   ├── (auth)/
│   │   │   ├── login/page.tsx
│   │   │   ├── register/page.tsx
│   │   │   ├── forgot-password/page.tsx
│   │   │   ├── reset-password/page.tsx
│   │   │   └── layout.tsx
│   │   ├── (worker)/
│   │   │   ├── worker/dashboard/page.tsx       # Stats, earnings chart, recent submissions
│   │   │   ├── worker/tasks/page.tsx           # Browse & filter tasks
│   │   │   ├── worker/tasks/[id]/page.tsx      # Task detail + submission form
│   │   │   ├── worker/submissions/page.tsx     # My submissions (paginated, filterable)
│   │   │   ├── worker/earnings/page.tsx        # Earnings portal + transaction history
│   │   │   ├── worker/withdrawals/page.tsx     # Withdrawal form + history
│   │   │   ├── worker/messages/page.tsx        # Real-time chat
│   │   │   ├── worker/profile/page.tsx         # Profile + stats + badges
│   │   │   ├── worker/settings/page.tsx
│   │   │   └── layout.tsx                      # Worker shell + auth guard
│   │   ├── (buyer)/
│   │   │   ├── buyer/dashboard/page.tsx        # Stats, task chart, pending submissions
│   │   │   ├── buyer/tasks/page.tsx            # My tasks table
│   │   │   ├── buyer/tasks/new/page.tsx        # Create task form
│   │   │   ├── buyer/tasks/[id]/page.tsx       # Task detail
│   │   │   ├── buyer/tasks/[id]/edit/page.tsx  # Edit task
│   │   │   ├── buyer/tasks/[id]/success/page.tsx
│   │   │   ├── buyer/submissions/page.tsx      # Review submissions (approve/reject)
│   │   │   ├── buyer/coins/page.tsx            # Purchase coins (Stripe/bKash/SSLCommerz)
│   │   │   ├── buyer/payments/page.tsx         # Payment history
│   │   │   ├── buyer/messages/page.tsx         # Real-time chat
│   │   │   ├── buyer/profile/page.tsx
│   │   │   └── layout.tsx                      # Buyer shell + auth guard
│   │   ├── (admin)/
│   │   │   ├── admin/dashboard/page.tsx        # Platform overview
│   │   │   ├── admin/users/page.tsx            # Manage users
│   │   │   ├── admin/tasks/page.tsx            # Manage tasks
│   │   │   ├── admin/submissions/page.tsx      # All submissions
│   │   │   ├── admin/withdrawals/page.tsx      # Process withdrawals
│   │   │   ├── admin/payments/page.tsx         # Platform payments
│   │   │   ├── admin/stats/page.tsx            # Advanced analytics
│   │   │   ├── admin/categories/page.tsx       # Category management
│   │   │   ├── admin/activity/page.tsx         # Activity log
│   │   │   ├── admin/ledger/page.tsx           # Balances, coin movements, corrections
│   │   │   └── layout.tsx                      # Admin shell + auth guard
│   │   ├── api/
│   │   │   ├── auth/[...nextauth]/route.ts
│   │   │   ├── health/route.ts                 # Liveness
│   │   │   ├── health/ready/route.ts           # Readiness (MongoDB, Redis)
│   │   │   ├── bkash/callback/route.ts         # bKash callback, credits coins
│   │   │   └── sslcommerz/{success,ipn,fail,cancel}/route.ts
│   │   └── api/v1/
│   │       ├── auth/                           # login, register, password reset, mobile token
│   │       ├── tasks/                          # list, create, get, update, delete
│   │       ├── submissions/                    # list, create, approve or reject
│   │       ├── payments/                       # packages, create-session, confirm, history,
│   │       │                                   #   admin-confirm, stripe/webhook
│   │       ├── wallet/transactions/route.ts    # Coin history
│   │       ├── withdrawals/                    # list, create, approve or reject
│   │       ├── notifications/
│   │       ├── messages/                       # conversation list and history
│   │       ├── socket-token/route.ts           # Signed token for the chat server
│   │       ├── admin/                          # stats, users, tasks, categories,
│   │       │                                   #   ledger (overview, transactions, open, reconcile)
│   │       └── uploads/imgbb/route.ts
│   ├── components/
│   │   ├── layout/
│   │   │   ├── Navbar.tsx                      # Public navbar
│   │   │   ├── Footer.tsx                      # Public footer
│   │   │   ├── Sidebar.tsx                     # Dashboard sidebar (worker/buyer/admin nav)
│   │   │   └── DashboardShell.tsx              # Dashboard wrapper with topbar
│   │   ├── ui/
│   │   │   ├── Badge.tsx                       # Status badge (pending/approved/rejected)
│   │   │   ├── Spinner.tsx
│   │   │   ├── Logo.tsx
│   │   │   ├── CountUp.tsx                     # Animated number counter
│   │   │   ├── StatsSection.tsx                # Homepage platform stats
│   │   │   ├── CoinPackageCards.tsx            # Homepage coin pricing cards
│   │   │   └── MarqueeStack.tsx                # "Built with" marquee
│   │   ├── admin/
│   │   │   ├── StatsDateFilter.tsx             # Date range preset selector
│   │   │   ├── RevenueLineChart.tsx            # Recharts line chart
│   │   │   └── ...
│   │   ├── messages/
│   │   │   └── MessagesUI.tsx                  # Full chat UI (conversation list + chat panel)
│   │   ├── notifications/
│   │   │   └── NotificationBell.tsx            # Bell icon with unread badge + dropdown panel
│   │   └── shared/
│   │       └── StatCard.tsx                    # Reusable dashboard stat card
│   ├── lib/
│   │   ├── db.ts                               # Mongoose connection helper
│   │   ├── auth.ts                             # NextAuth config + session callbacks
│   │   ├── coins.ts                            # coinsToUsdWithdraw() utility
│   │   ├── ledger/                             # Double-entry coin ledger (postTransaction, reconcile)
│   │   ├── payments/                           # creditPayment() and gateway verification
│   │   ├── socket-token.ts                     # Signs the chat token
│   │   ├── health.ts, logger.ts                # Health checks, pino logger
│   │   ├── constants.ts                        # COIN_PACKAGES, PAYMENT_GATEWAYS, MIN_WITHDRAWAL_COINS
│   │   ├── notifications.ts                    # createNotification() helper
│   │   ├── statsDateRange.ts                   # Date range resolver for admin analytics
│   │   └── validators/                         # Zod schemas (task, submission, withdrawal)
│   ├── models/
│   │   ├── User.ts
│   │   ├── Task.ts
│   │   ├── Submission.ts
│   │   ├── Payment.ts
│   │   ├── Withdrawal.ts
│   │   ├── Notification.ts
│   │   ├── Message.ts
│   │   ├── Category.ts, Contact.ts, PasswordResetToken.ts
│   │   ├── LedgerTransaction.ts, LedgerAccount.ts
│   │   └── BkashToken.ts
│   ├── store/
│   │   ├── index.ts                            # Redux store
│   │   └── uiSlice.ts                          # sidebarOpen, notificationPanelOpen
│   ├── hooks/
│   │   ├── useSocket.ts                        # Socket.io hook (send, receive, typing)
│   │   └── ...
│   └── types/
│       └── index.ts                            # IUser, ITask, ISubmission, IPayment, IWithdrawal, INotification, IMessage, IConversation
├── server/                                     # Express + Socket.io chat server (own package.json)
│   ├── index.js, socket.js                     # Server and socket events
│   ├── middleware/socketAuth.js                # Verifies the signed token
│   └── test/
├── scripts/                                    # seed, ledger:open, ledger:reconcile
├── docs/adr/                                   # Design decisions
├── deploy/                                     # VPS deploy runbook and scripts
├── .github/workflows/ci.yml                    # CI
└── public/
```

---

## 💬 Real-Time Messaging

TaskHub includes a full Socket.io powered messaging system between Workers and Buyers, scoped to individual tasks.

**Architecture:**

- A separate Express + Socket.io server runs independently (deployed on Render)
- The Next.js frontend connects via `socket.io-client` using a custom `useSocket` hook
- Conversations are identified by a `conversationId` derived from `taskId + buyerId + workerId`
- The browser gets a signed token from `GET /api/v1/socket-token` (valid for 10 minutes, HS256, signed with `SOCKET_JWT_SECRET`) and sends it when it connects. A new token is fetched on every connect and reconnect
- The server takes the user's identity only from the token. A missing, forged or expired token is rejected, and so is every connection if the secret is missing or too short
- Only the two people in a conversation can join it, send, type or mark messages read, and the database must confirm that the task exists and one of them is its buyer. Messages are limited to 2000 characters
- `GET /api/v1/messages/[conversationId]` applies the same membership rule: 400 for a malformed ID, 403 for anyone else

**Features:**

- Conversation list sidebar showing all active chats with last message preview and unread count badge
- Real-time message delivery without page refresh
- Typing indicators — animated bouncing dots appear while the other user is typing, with 1.5s debounce
- Read receipts — single ✓ for sent, double ✓✓ for read
- Messages persist in MongoDB and are fetched via TanStack Query on conversation open
- Auto-scroll to latest message on new incoming messages
- Mobile-responsive — single panel toggle between conversation list and chat view
- Deep-link support — open a specific conversation directly via URL query params (`?conv=&taskId=&otherId=&otherName=`)
- Workers can open a chat from a task detail page; Buyers can open a chat from a submission review

**Socket events:**

- `join:conversation` / `leave:conversation`: enter or leave a conversation room
- `message:send`: emit new message
- `message:receive`: receive incoming message
- `message:error`: a message was refused
- `typing:start` / `typing:stop`: typing indicator events
- `messages:read`: mark conversation messages as read

---

## 🔔 Notification System

Notifications are created server-side whenever key events occur and delivered to the user's bell icon in the dashboard topbar.

**Triggers:**

- Worker submits proof → Buyer receives "New submission on [task]"
- Buyer approves submission → Worker receives "Your submission was approved, +X coins"
- Buyer rejects submission → Worker receives "Your submission was rejected", with the reason and what they can do
- Admin approves withdrawal → Worker receives "Your withdrawal of X coins has been approved"
- Admin rejects withdrawal → Worker receives "Your withdrawal request was rejected"

**UI behaviour:**

- Bell icon shows red badge with unread count (capped at 9+)
- Clicking the bell opens a fixed dropdown panel positioned relative to the button
- Panel shows all notifications sorted newest first, unread items highlighted
- "Mark all read" button clears the badge
- Panel closes on outside click
- Polls every 30 seconds via TanStack Query `refetchInterval`
- Redux manages the open/close state of the panel (`notificationPanelOpen` in `uiSlice`)

---

## 💰 Coin Economy

The coin system is the core business model of TaskHub. It is intentionally asymmetric to generate platform revenue.

| Action                       | Rate                  |
| ---------------------------- | --------------------- |
| Buyer purchases coins        | 10 coins = $1 USD     |
| Worker withdraws coins       | 20 coins = $1 USD     |
| Minimum withdrawal threshold | 200 coins (≈ $10 USD) |
| New Worker signup bonus      | 10 coins              |
| New Buyer signup bonus       | 50 coins              |

**How the platform earns:**
The spread between the buy rate and the withdrawal rate is the platform fee. Example: a Buyer funds a task with 100 coins ($10). A Worker earns those 100 coins and withdraws them for $5. TaskHub keeps the $5 difference — no hidden fees, no commission taken from individual transactions.

**Coin Packages (Buyer purchase):**

| Package | Coins | Price |
| ------- | ----- | ----- |
| Starter | 10    | $1    |
| Basic   | 150   | $10   |
| Pro     | 500   | $20   |
| Elite   | 1000  | $35   |

**Coin ledger:**
Every coin movement is a double-entry journal entry in `ledger_transactions`. The entries of each transaction add up to zero, so coins only move between accounts and never appear or vanish. There are three kinds of account: a user account (its balance is `User.coins`), a task escrow account that holds the coins for a task's open slots and pending submissions, and a few system accounts (for example issuance and promotions). One function, `postTransaction`, is the only code that changes a balance. It writes the journal entry and the balance change in the same MongoDB transaction, and each entry has a unique key, so a retried request never posts twice. Journal entries are never edited or deleted. A debit that would overdraw an account fails and rolls back the whole transaction. Users see their history on the coin pages (`GET /api/v1/wallet/transactions`), and admins see all balances and movements on `/admin/ledger`, where they can also check the books and correct a balance: with a fresh two-factor code and a reason the user reads, as a new journal entry, never as an edit. Design and trade-offs: [ADR 0002](docs/adr/0002-coin-ledger.md).

- Creating a task moves the cost from the buyer to the task's escrow. Raising or lowering the payout or worker count charges or refunds the difference. Task payouts must be whole coins.
- Deleting a task refunds the unfilled slots from escrow.
- Approving a submission pays the worker from escrow.

**Withdrawal flow:**

1. Worker navigates to `/worker/withdrawals`
2. Enters coin amount (min 200, max = current balance)
3. USD equivalent shown read-only (auto-calculated)
4. Selects payment method (Stripe / bKash / SSLCommerz)
5. Enters account/card number
6. SweetAlert2 confirmation dialog before submit
7. Withdrawal record created with `status: pending`
8. Admin reviews and approves/rejects from `/admin/withdrawals`
9. On approval: coins deducted from the worker through the ledger (checked against the balance at that moment), notification sent
10. On rejection: notification sent with optional reason

---

## 💳 Payment Flow (Coin Purchase)

Coins are credited only after the payment provider confirms the payment. The browser is never trusted: returning from a gateway or calling an API route does not add coins by itself.

1. Buyer selects a coin package on `/buyer/coins`
2. Selects payment gateway (Stripe, bKash, or SSLCommerz)
3. POST to `/api/v1/payments/create-session` saves a `pending` Payment and returns the gateway's payment page URL (a Stripe Checkout Session, a bKash payment or an SSLCommerz session)
4. Buyer pays on the gateway's hosted page
5. The provider's confirmation credits the coins:
   - **Stripe:** the webhook at `/api/v1/payments/stripe/webhook` and the buyer's call to `/api/v1/payments/confirm` both fetch the Checkout Session from Stripe and require `payment_status` to be `paid`, the matching payment, and a matching amount and currency
   - **SSLCommerz:** `/api/sslcommerz/success` and `/api/sslcommerz/ipn` both validate the `val_id` with SSLCommerz and require a `VALID` or `VALIDATED` status, the matching `tran_id`, and a matching amount and currency. A `val_id` can be used once
   - **bKash:** `/api/bkash/callback` executes the payment with bKash and requires `Completed`, a matching `paymentID` and invoice, a `trxID`, and a matching amount and currency
6. All paths call one function, `creditPayment` (`src/lib/payments/credit.ts`). In one MongoDB transaction it checks the payment, flips it from `pending` to `success` only if it is still pending, and posts the coins to the ledger. A second call for the same payment, even at the same moment, credits nothing
7. Unique indexes on the provider's validation ID and transaction ID mean one receipt can never credit two payments
8. `/api/v1/payments/confirm` never credits bKash or SSLCommerz payments. For those it only reports the current status
9. The Payment record keeps the gateway, coins, amount, transaction IDs, status and how it was credited. An admin can confirm a stuck payment by hand with `/api/v1/payments/admin-confirm`
10. The buyer's page reads the new balance and the session is updated

bKash grant tokens are reused for 50 minutes and shared through MongoDB, with one retry on a 401.

---

## 🗄️ Database Schema

**User**

```
name, email, passwordHash, photoUrl
role: "worker" | "buyer" | "admin"
coins: Number            (cached balance of the user's ledger account)
ledgerOpenedAt: Date
status: "active" | "suspended"
createdAt, updatedAt
```

**Task**

```
title, details, category
buyerId, buyerName, buyerEmail
requiredWorkers, filledWorkers
payableAmount (coins per worker)
completionDate
submissionInfo (instructions)
imageUrl
status: "open" | "closed" | "blocked" | "archived"
escrowReleasedAt
createdAt, updatedAt
```

**Submission**

```
taskId, taskTitle, taskBuyerId, taskBuyerName
workerId, workerName, workerEmail
payableAmount
details, proofLinks[], proofImageUrl
rejectionReason
status: "pending" | "approved" | "rejected"
createdAt, updatedAt
```

**Payment**

```
userId, userEmail
gateway: "stripe" | "bkash" | "sslcommerz"
coinsPurchased, amount, currency
status: "pending" | "success" | "failed"
gatewayTransactionId, gatewayValidationId   (unique when set)
stripeSessionId
paidAt, creditedVia ("stripe" | "bkash" | "sslcommerz" | "admin"), confirmedBy
meta
createdAt, updatedAt
```

**Withdrawal**

```
workerId, workerName, workerEmail
coinRequested, amount (USD)
paymentSystem, accountNumber
status: "pending" | "approved" | "rejected"
processedAt
createdAt, updatedAt
```

**Notification**

```
toUserId, toEmail
message, actionRoute
type: "info" | "success" | "warning"
isRead: Boolean
createdAt
```

**Message**

```
conversationId, taskId
senderId, senderName, senderPhoto
receiverId, receiverName, receiverPhoto
content
isRead: Boolean
createdAt
```

**LedgerTransaction** (`ledger_transactions`, append-only)

```
type: "topup" | "signup_bonus" | "task_fund" | "task_adjust" | "task_reprice"
      | "task_refund" | "submission_payout" | "submission_reject_refund"
      | "withdrawal" | "admin_adjustment" | "forfeit" | "opening" | "reversal"
idempotencyKey (unique)
entries: [{ accountId, amount }]   (integers, sum to exactly 0)
meta: taskId, submissionId, paymentId, withdrawalId, userId
reversalOf, createdBy
createdAt
```

**LedgerAccount** (`ledger_accounts`)

```
_id: "system:<name>" | "escrow:task:<taskId>"
kind: "system" | "escrow"
balance: Number (cached)
allowNegative: Boolean
```

User accounts (`user:<id>`) have no document here. Their balance is `User.coins`.

**BkashToken** (`bkash_tokens`)

```
_id: "grant"
idToken
expiresAt
```

One document holds the current bKash grant token, so every serverless instance can reuse it.

---

## 🔐 Authentication & Authorization

**Providers:**

- Google OAuth — one-click login for all roles
- Credentials — email + bcryptjs hashed password

**Session:**

- NextAuth v5 JWT sessions
- Custom `jwt` and `session` callbacks embed `id`, `role`, and `coins` into `session.user`
- Session updated after coin purchases and withdrawals via `update()` from `useSession`

**Route protection:**

- Each role layout (`(worker)`, `(buyer)`, `(admin)`) calls `auth()` server-side and redirects unauthorized users
- All API route handlers verify session and enforce role checks before any DB operation
- Authenticated users are redirected away from `/login` and `/register`

**Registration flow:**

1. User selects role (Worker or Buyer) on step 1
2. Fills name, email, password, optional profile photo URL on step 2
3. Zod validates on client; server re-validates before writing to DB
4. User created with role-appropriate coin bonus (Worker: 10, Buyer: 50)
5. NextAuth auto-signs in and redirects to the correct dashboard

---

## 🔌 API Reference

### Auth

```
POST  /api/auth/[...nextauth]     NextAuth handler (login, OAuth callback, session)
```

### Tasks

```
GET    /api/v1/tasks               List tasks (public browse, with filters)
POST   /api/v1/tasks               Create task (buyer only, moves coins to escrow)
GET    /api/v1/tasks/[id]          Get single task
PUT    /api/v1/tasks/[id]          Update task (buyer only, charges or refunds the cost difference)
DELETE /api/v1/tasks/[id]          Delete task + refund unfilled slots (buyer only)
```

### Submissions

```
GET    /api/v1/submissions                   List submissions (worker: mine | buyer: for my tasks)
POST   /api/v1/submissions                   Create submission (worker only)
PATCH  /api/v1/submissions/[id]/status       Approve or reject (buyer only)
```

### Public API, webhooks and MCP

For a buyer's own programs ([docs/public-api.md](docs/public-api.md), [docs/mcp.md](docs/mcp.md)). The page `/buyer/developer` uses the first nine; the others take an API key.

```
GET    /api/v1/api-keys                              List my keys (never the key itself)
POST   /api/v1/api-keys                              Make a key with the scopes it needs (shown once)
DELETE /api/v1/api-keys/[id]                         Revoke a key
GET    /api/v1/webhooks                              List my webhooks
POST   /api/v1/webhooks                              Add a webhook (signing secret shown once)
DELETE /api/v1/webhooks/[id]                         Remove a webhook
POST   /api/v1/webhooks/[id]/test                    Send one signed test message now
GET    /api/v1/webhook-deliveries                    What was sent, and how the server answered
POST   /api/v1/webhook-deliveries/[id]/redeliver     Send a message again
GET    /api/v1/external/tasks                        List my tasks
POST   /api/v1/external/tasks                        Create a task (idempotent)
GET    /api/v1/external/tasks/[id]                   Get one of my tasks
POST   /api/v1/external/tasks/[id]/close             Close a task and get the unused coins back
GET    /api/v1/external/submissions                  List the work sent to my tasks
GET    /api/v1/external/submissions/[id]             Get one submission
POST   /api/v1/external/submissions/[id]/approve     Approve it
POST   /api/v1/external/submissions/[id]/reject      Reject it with a reason
POST   /api/mcp                                      MCP server (Streamable HTTP)
```

### Payments

```
GET   /api/v1/payments/packages              List coin packages
POST  /api/v1/payments/create-session        Start a Stripe, bKash or SSLCommerz payment
POST  /api/v1/payments/confirm               Check a payment with Stripe and credit coins (reports status only for bKash and SSLCommerz)
POST  /api/v1/payments/stripe/webhook        Stripe webhook handler
POST  /api/v1/payments/admin-confirm         Confirm a payment by hand (admin)
GET   /api/v1/payments/history               List my payments
GET   /api/bkash/callback                    bKash callback (verifies and credits)
POST  /api/sslcommerz/success                SSLCommerz success redirect (verifies and credits)
POST  /api/sslcommerz/ipn                    SSLCommerz IPN (verifies and credits)
POST  /api/sslcommerz/fail                   SSLCommerz fail redirect (redirect only)
POST  /api/sslcommerz/cancel                 SSLCommerz cancel redirect (redirect only)
```

### Wallet

```
GET   /api/v1/wallet/transactions            My coin history (newest first, cursor-paginated)
```

### Withdrawals

```
GET    /api/v1/withdrawals                   List my withdrawals (worker)
POST   /api/v1/withdrawals                   Create withdrawal request (worker)
PATCH  /api/v1/withdrawals/[id]/approve      Approve or reject (admin)
```

### Notifications

```
GET   /api/v1/notifications                  List my notifications
POST  /api/v1/notifications/read-all         Mark all as read
```

### Messages

```
GET   /api/v1/messages                       List my conversations
GET   /api/v1/messages/[conversationId]      Get messages in a conversation (participants only)
GET   /api/v1/socket-token                   Short-lived signed token for the chat server
```

Messages are sent over Socket.io, not over a REST route.

### Admin

```
GET    /api/v1/admin/stats                   Platform analytics (date-range filterable)
GET    /api/v1/admin/users                   List all users
PATCH  /api/v1/admin/users/[id]              Update user role or status
DELETE /api/v1/admin/users/[id]              Delete user
POST   /api/v1/admin/users/[id]/coins        Add coins to a balance or take some away, with a reason
POST   /api/v1/admin/users/lookup            Find a user by email address
GET    /api/v1/admin/tasks                   List all tasks
PATCH  /api/v1/admin/tasks                   Block, unblock or end a task, with a reason for its buyer
POST   /api/v1/admin/ledger/open             Open ledger accounts ahead of time (dry run by default)
GET    /api/v1/admin/ledger/reconcile        Check every balance against the journal
POST   /api/v1/admin/ledger/reconcile        The same check, stored for the dashboard's warning
GET    /api/v1/admin/ledger/overview         Balance of every kind of account and the last check
GET    /api/v1/admin/ledger/transactions     The journal, by account, kind and day
GET    /api/v1/admin/referrals               The referral programme: its cost, and who invited whom
```

### Health

```
GET   /api/health                            Liveness
GET   /api/health/ready                      Readiness (MongoDB, and Redis when configured)
```

### Uploads

```
POST  /api/v1/uploads/imgbb                  Upload a picture (checked and cleaned, then stored at imgBB)
```

Other routes exist for categories, contact, the leaderboard, profile, password changes and auth (login, register, password reset, mobile sign-in). Each one is in `src/app/api`.

---

## 📱 Pages — Full List

### Public:

| Route           | Description                                                                             |
| --------------- | --------------------------------------------------------------------------------------- |
| `/`             | Homepage — hero, how it works, rules, open tasks, coin economy, top workers, about the project, FAQ, CTA |
| `/tasks`        | Public task listing teaser                                                              |
| `/leaderboard`  | Top 20 workers by approved coins — podium for top 3, full rankings table                |
| `/how-it-works` | Step-by-step guide for Workers and Buyers, coin economy explainer, payment methods      |
| `/about`        | About the platform                                                                      |
| `/faq`          | Frequently asked questions                                                              |
| `/terms`        | Terms of service                                                                        |
| `/privacy`      | Privacy policy                                                                          |
| `/support`      | Support contact                                                                         |
| `/contact`      | Contact form                                                                            |
| `/blog`         | Blog post list                                                                          |
| `/blog/[slug]`  | A single blog post                                                                      |
| `/tasks/[id]`   | Public task detail page                                                                 |
| `/payment-return` | Landing page after a gateway payment (SSLCommerz redirects here)                      |
| `/help`         | Help articles, and a help bot that answers only from them                               |
| `/help/[slug]`  | A single help article                                                                   |
| `/support/tickets/[id]` | One support request with its answers (for the person who sent it)                       |
| `/api/docs`     | The API described for programmers, generated from the code                              |
| `/offline`      | Shown by the installed app when there is no connection                                  |

### Auth:

| Route              | Description                                          |
| ------------------ | ---------------------------------------------------- |
| `/login`           | Email/password + Google OAuth login                  |
| `/register`        | 2-step registration — choose role, then fill details |
| `/forgot-password` | Request password reset email                         |
| `/reset-password`  | Set new password via token                           |
| `/auth/mobile-google` | Hands a Google sign-in back to the mobile app through a `taskhub://` link (not for direct use) |
| `/verify-email`    | Confirms an email address from the link in the message |

### Worker Dashboard:

| Route                 | Description                                                                               |
| --------------------- | ----------------------------------------------------------------------------------------- |
| `/worker/dashboard`   | Stats cards, 7-day earnings bar chart, performance panel, recent submissions, quick links |
| `/worker/tasks`       | Browse tasks with search, category filter, min payout filter, sort by payout/deadline     |
| `/worker/tasks/[id]`  | Task detail — full description, buyer info, slots remaining, deadline, submission form    |
| `/worker/submissions` | All my submissions — paginated, filterable by status, with status badges                  |
| `/worker/earnings`    | Earnings portal — balance cards, full transaction history (earnings + withdrawals)        |
| `/worker/withdrawals` | Withdrawal form + history table                                                           |
| `/worker/messages`    | Real-time chat — conversation list + chat panel                                           |
| `/worker/profile`     | Profile with stats and badges                                                             |
| `/worker/settings`    | Account settings                                                                          |
| `/worker/verification` | Documents and payout details, sent once and checked by an admin                           |
| `/worker/withdrawals/confirm` | Confirms a withdrawal from the link in the email                                          |

### Buyer Dashboard:

| Route                       | Description                                                                                   |
| --------------------------- | --------------------------------------------------------------------------------------------- |
| `/buyer/dashboard`          | Stats cards, 7-day task activity chart, overview panel, pending submissions list, quick links |
| `/buyer/tasks`              | My tasks table — title, status, workers, payout, deadline, actions                            |
| `/buyer/tasks/new`          | Create task form — all fields with coin cost preview                                          |
| `/buyer/tasks/[id]`         | Task detail view                                                                              |
| `/buyer/tasks/[id]/edit`    | Edit task fields                                                                              |
| `/buyer/tasks/[id]/success` | Post-creation success page                                                                    |
| `/buyer/submissions`        | Review pending submissions — view proof, approve or reject                                    |
| `/buyer/coins`              | Purchase coins — gateway selector + 4 package cards                                           |
| `/buyer/payments`           | Payment history table                                                                         |
| `/buyer/messages`           | Real-time chat — conversation list + chat panel                                               |
| `/buyer/profile`            | Profile page                                                                                  |
| `/buyer/tasks/bulk`         | Create many tasks from a CSV file, checked row by row first                                   |
| `/buyer/disputes`           | Appeals against rejected work, and the buyer's answer                                         |
| `/buyer/developer`          | API keys, webhooks and the log of what was sent                                               |

### Admin Dashboard:

| Route                | Description                                                                                                                                    |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `/admin/dashboard`   | Platform overview — user counts, task counts, revenue, recent activity                                                                         |
| `/admin/users`       | Manage all users — filter by role/status, update role, suspend, delete                                                                         |
| `/admin/tasks`       | Manage all tasks — filter, view, block with a reason, or end (the coins of unfilled slots go back)                                             |
| `/admin/submissions` | All platform submissions                                                                                                                       |
| `/admin/withdrawals` | Pending withdrawal requests — approve or reject                                                                                                |
| `/admin/payments`    | All platform payments                                                                                                                          |
| `/admin/stats`       | Advanced analytics — KPI cards, revenue chart, task volume, category split, submission funnel, gateway breakdown, top workers, recent payments |
| `/admin/categories`  | Category management                                                                                                                            |
| `/admin/activity`    | Platform activity log                                                                                                                          |
| `/admin/profile`     | Admin profile                                                                                                                                  |
| `/admin/worker-applications` | New workers waiting for approval, longest wait first                                                                                           |
| `/admin/disputes`    | Appeals against rejected work, oldest first                                                                                                    |
| `/admin/fraud`       | Reused screenshots and accounts that share a device: look at the accounts, then dismiss, warn or suspend all of them                          |
| `/admin/payment-events` | Every webhook and callback of the payment gateways, with a safe replay                                                                         |
| `/admin/support`     | Support tickets and the feedback on the help bot's answers                                                                                     |
| `/admin/settings`    | Earning caps, withdrawal limits and trust levels                                                                                               |
| `/admin/ledger`      | Whether the coin ledger balances, every coin movement to search, and corrections of a balance                                                  |
| `/admin/referrals`   | What the referral programme costs, why rewards were blocked, and who invited whom                                                              |
| `/admin/ai-spend`    | What the AI features cost, per feature and per day                                                                                             |
| `/admin/outbox`      | Queued notices, emails and webhooks, with a retry for failed ones                                                                              |
| `/admin/audit`       | Who did what, when and why, with a CSV export                                                                                                  |
| `/admin/security`    | Two-factor sign-in and recovery codes                                                                                                          |

## Assignment Submission Notes

This project was originally built as a broader multi-role platform, but the dashboard, earnings, payments, withdrawals, and analytics areas directly cover the core ideas requested in the Finance Dashboard UI assignment. Instead of limiting the experience to a single page, the finance-related UI is distributed across role-specific dashboards for workers, buyers, and admins.

### Repository And Live Links

- Repository: [https://github.com/masumislambadsha/taskhub](https://github.com/masumislambadsha/taskhub)
- Live Deployment: [https://task-hub-io.vercel.app](https://task-hub-io.vercel.app)

### Demo Credentials

- Worker: `worker@taskhub.com` / `121212`
- Buyer: `buyer@taskhub.com` / `121212`
- Demo Admin (read-only): `admin@taskhub.com` / `121212`

Every visitor shares these accounts. That is why their name, photo and password cannot be changed, no email is sent to them, and they take no personal details: withdrawals and the worker application are switched off for them (`src/lib/demo-accounts.ts`). Sign up for free to try those.

### How This Project Meets The Assignment Requirements

#### 1. Dashboard Overview

- Summary cards are implemented across the worker, buyer, and admin dashboards.
- Time-based visualizations are present through weekly earnings, 7-day task activity, and revenue trend views.
- Categorical and comparison views are present through category split, payment gateway breakdown, platform health, and performance summaries.

#### 2. Transactions Section

- The finance-related transaction experience is split across role dashboards.
- Workers can review earnings and withdrawal history.
- Buyers can review payment history for coin purchases.
- Admins can review and manage platform payments.
- These sections include core transaction details such as date, amount, status, payment method, and role-specific transaction context.
- Filtering, sorting, and search patterns are used throughout the dashboard experience, especially in task browsing, activity views, and management tables.

#### 3. Basic Role-Based UI

- The interface changes based on authenticated role: worker, buyer, and admin.
- Workers mainly view earnings, submissions, and withdrawals.
- Buyers manage spending, tasks, and submissions.
- Admins can manage users, tasks, payments, withdrawals, and platform analytics.

#### 4. Insights Section

- The project includes insight-oriented dashboard content such as revenue growth, approval and completion rates, top workers, top performing tasks, category distribution, payment gateway split, pending withdrawals, and platform health indicators.

#### 5. State Management

- TanStack Query is used for async/server data fetching and caching.
- Redux Toolkit is used for shared UI state management.
- NextAuth session state drives role-based access and conditional dashboard behavior.

#### 6. UI And UX Expectations

- The application is responsive across mobile, tablet, and desktop layouts.
- Loading states, empty states, badges, cards, tables, and charts are implemented throughout the dashboard experience.
- The interface focuses on readability, clear hierarchy, and practical user flows for finance-related actions.

### Local Setup

1. Run `npm install`
2. Add the required environment variables in `.env`
3. Run `npm run dev`
4. Open [http://localhost:3000](http://localhost:3000)

---
