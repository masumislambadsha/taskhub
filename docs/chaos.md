# Failure (chaos) tests and the rolling restart

Measured on **one shared Firecracker VM with 4 vCPUs and 15.7 GB RAM** (a sandbox, not the target VPS): 2 web, 2 realtime, 1 worker, Redis, MongoDB (a one-node replica set), Nginx and the monitoring containers, plus the load generator, all on the same 4 CPUs (load average 0.1 to 2.2 at the start of each run). Environment, versions and how to reproduce: [local-measurements.md](local-measurements.md). These show what this code does on this machine under one particular load; they do not predict production.

## Method

`load/work.js` (k6 0.54.0): 100 workers submit proofs and 10 buyers approve them, so every request moves coins through the ledger. Each run is 110 s at 3 s think time (about 50 requests per second, 25 submissions per worker), started after a fresh `npm run load:work-setup`. 25 s in, one failure is injected, held, then undone. `-e LOGFAIL=1` prints the time of every failed request, which is lined up with the injection time. "Failed" means any response other than the expected 200 or 201, or no response. Before and after each run: `npm run ledger:reconcile` and a count check (every approved submission has exactly one `submission_payout` transaction, no duplicate idempotency keys). One run per scenario unless stated; not repeated.

## Results: stack with web and worker load

| Failure (injected under the work load) | Held | Failed requests | Other effects | Recovery | Ledger after |
|---|---|---|---|---|---|
| `docker stop` web1 (the stop took 6 s) | 26 s | 0 of 5,759 | p95 585 ms, max 2.0 s | all containers healthy 5 s after `docker start` | reconcile ok; payouts = approved (2,500 more) |
| `docker kill` web2 | 20 s | 3 of 5,815 (0.05%): two 502s at the kill, and one request that had hung for the 60 s timeout and failed 61 s later | max latency 60 s (that one request) | healthy 5 s after start | reconcile ok; payouts = approved |
| `docker stop` Redis | 20 s | 0 of 5,869 | p95 2.76 s, max 4.5 s over the whole run (probably the Redis calls of the rate limiter and the queue waiting for their time-outs; the cause was not checked) | healthy 5 s after start | reconcile ok; payouts = approved |
| `docker restart` MongoDB | about 10 s | 0 of 6,089 | p95 208 ms, max 2.2 s | healthy 9 s after the restart command returned | reconcile ok; payouts = approved |
| MongoDB primary step-down (`replSetStepDown` 15 s, forced; a one-node set cannot do a normal step-down, it refuses: "No electable secondaries caught up") | 15 s with no primary | **815 of 5,988 (13.6%)**, all HTTP 500 ("Not primary so we cannot begin or continue a transaction" and "not primary"), from 0.5 s to 15.5 s after the step-down | the stack connects with `directConnection=true` (as `compose.yml` does) so the driver does not wait for an election | recovered on its own when the node became primary again; no manual action | reconcile ok; payouts = approved |
| the same step-down, connecting the way Atlas does (`mongodb://mongo:27017/taskhub?replicaSet=mongo`, local override) | 15 s | **107 of 5,900 (1.8%)**, all HTTP 401 (sessions refused: see below), from 10.6 s to 14.8 s after the step-down | p95 833 ms, max 15.2 s (the driver waited for the election) | on its own | reconcile ok; payouts = approved |
| `docker pause` MongoDB | 10 s | 0 of 6,029 | max latency 11.4 s | healthy 30 s after unpause (container health checks) | reconcile ok; payouts = approved |
| `docker stop` worker | 30 s | 0 of 6,107 | queue depth and the outbox were not captured in this run | healthy 5 s after start | reconcile ok; payouts = approved |

No coin movement was lost or doubled in any run: reconcile reported zero mismatches before and after, and the payout count equalled the approved count with no duplicate idempotency keys. A disk-full event during later work stopped the MongoDB container once outside any scenario (it was restarted, the reconcile was ok afterwards); it is not part of these results.

**What the step-down showed.** The 401s are not the ledger failing: the session check reads the user from MongoDB on every request (`refreshToken` in `src/lib/auth-session.ts`) and when that read fails Auth.js returns no session, so a valid user is answered "unauthorized" for the length of the election. A client may read that as being logged out. I tried retrying the ledger transaction on "not primary" errors (`inLedgerTransaction`): it did not change the outcome (104 failed instead of 107, still 401s) because the failures happen before the ledger, so I did not keep it. Not fixed: treating a database error in the session check as "service unavailable" instead of "not signed in" is a security-sensitive change that needs an owner decision.

## Results: realtime (chat)

40 socket.io clients (default automatic reconnection) connected through Nginx, joined their conversation and sent one message per second each (2,360 messages per run). All 40 sockets sat on one realtime instance (Nginx hashes the client IP and all clients here share one), and that instance was stopped. Runs: `docker stop` (it waits for the 10 s stop timeout) and `docker kill`, instance held down 20 s, then started.

| | Clients that lost the connection | Median time to reconnect | Messages saved of 2,360 sent | Ledger reconcile |
|---|---|---|---|---|
| `docker stop`, before the Nginx fix | 40 of 40 | 21.6 s (back only after the stopped instance returned) | 1,888 | ok |
| `docker kill`, before the Nginx fix | 40 of 40 | 21.7 s | 1,892 | ok |
| `docker stop`, after the fix | 40 of 40 | 3.6 s (to the other instance) | 2,320 | ok |
| `docker kill`, after the fix | 40 of 40 | 3.5 s (to the other instance) | 2,360 | ok |

The fix is `proxy_connect_timeout 2s;` in the `/socket.io/` location (`docker/nginx/default.conf`, and the same line in `deploy/nginx/taskhub.conf`). Nginx's default connect timeout is 60 s and Socket.io clients give up after 20 s, so a client whose hash landed on the dead instance never got through until that instance came back. Why 40 of the messages are still missing in the first "after" row was not checked; the likely cause is the 20 per 10 s per-user limit refusing the burst of messages a reconnecting client sends from its buffer.

**Not fixed, seen here:** stopping a realtime instance that holds sockets takes the full 10 s stop timeout and the log says "shutdown timed out, forcing exit": the SIGTERM shutdown in `server/lib/scale.js` does not finish while clients are connected (with no sockets it finishes at once). So clients are dropped at the end of the 10 s, not at its start. I did not find the cause. `compose.prod.yml` gives realtime a 15 s stop grace.

## Rolling restart under load (`deploy/deploy.sh`)

The real `deploy/deploy.sh` with `compose.prod.yml`: Redis and the worker, then `web1`, `web2`, `realtime1`, `realtime2` one at a time, waiting for each health check (34 to 35 s in total). MongoDB was a container, the front was Nginx with `deploy/nginx/taskhub.conf` (port changed to 8080). The `work.js` load ran through Nginx at about 44 requests per second (2 s think time, 130 s).

| Run | Failed requests | Detail |
|---|---|---|
| deploy v1 to v2 | 45 of 5,715 (0.79%) | all HTTP 502, writes only (20 submissions, 25 approvals) |
| deploy v1 to v2, again | 19 of 5,712 (0.33%) | all 502, writes (14 submissions, 5 approvals) |
| `max_fails=0` experiment, deploy v2 to v1 | 197 of 5,652 (3.5%) | worse; reverted |

So this is **not zero downtime**: 0.3 to 0.8% of the requests failed, and all of the failures were POSTs and PATCHes. GETs were retried onto the other instance by `proxy_next_upstream`. Nginx's log shows "upstream prematurely closed connection" and "Connection reset by peer" (requests in flight when a container was stopped, or sent to a container that Docker's port proxy still accepted while it was starting) and, a few times, "no live upstreams" (the instance that had just restarted was still marked down for 10 s by `max_fails=3 fail_timeout=10s` when the other one stopped). Next.js exits at once on SIGTERM and does not finish in-flight requests. Nginx does not retry a request that was already sent, unless it is idempotent. The app's clients do not retry. Setting `max_fails=0` so that an instance is never marked down was tried and made it worse (more requests went to a starting container), so the original values stay. Reconcile after each run: ok. The graceful drain that was missing here has since been written (see "After the fixes"); client retries with the existing `Idempotency-Key` are now written (see "Client retries" below), but not re-measured.

## After the fixes (code only, not re-measured)

Three problems found above were fixed in code afterwards. **None of the drills was re-run, so the numbers in the tables above are still the only measurements: they describe the code before these fixes.**

| Problem | Fix | Verified how | Not verified |
|---|---|---|---|
| Web container exits at once on SIGTERM, requests in flight get 502 during a rolling restart | `scripts/web-server.cjs` is the image's entry point: it captures the `http.Server` that the Next.js standalone `server.js` creates, stops accepting connections on SIGTERM/SIGINT, lets running requests finish, ends idle keep-alive connections and exits 0 (exit 1 after `GRACEFUL_SHUTDOWN_MS`, default 25 s). `/api/health/ready` answers 503 once shutdown starts. `stop_grace_period: 35s` in `compose.yml` and `compose.prod.yml` | node tests (`npm run test:web-server`, in CI); a unit test of the readiness route; a manual run of a real `BUILD_STANDALONE=1` build behind the wrapper: SIGTERM stopped the listener and the process exited 0 | the rolling-restart failure rate (was 0.33 to 0.79%); behaviour behind Nginx under load |
| Realtime shutdown ran into its 10 s timer when sockets were connected | `server/lib/scale.js` tracks every TCP connection and destroys the ones still open 2 s after `io.close()` | `server/test/shutdown.test.js` | stopping a real instance with 40 sockets in Docker |
| Session check read failure answered 401 during a MongoDB election | a database failure in `refreshToken` or the bearer lookup marks the session unverified, `auth()` throws `AuthUnavailableError`, API routes answer 503 `SERVICE_UNAVAILABLE` with `Retry-After: 5`. Absent or invalid sessions are still 401 and a database failure never authenticates a request | unit tests in `src/lib/auth-session.test.ts`, the error-code and message tests (English and Bangla), and the full e2e suite (48 passed) | the 1.8% figure during a real step-down |

Not changed: the one request that hung 60 s when a web container was killed (SIGKILL gives no chance to drain), and the 13.6% of 500s when connected with `directConnection=true`.

## Client retries (code only, not re-measured)
`src/lib/client-retry.ts` adds retries to the axios instance every page uses (installed once in `src/components/Providers.tsx`). It retries a **network error (no response) or a 502, 503 or 504**, up to 3 times, with exponential backoff and full jitter (random wait up to 300 ms, 600 ms, 1.2 s, capped at 4 s) and honours a `Retry-After` on a 503 (capped at 5 s). A **GET, HEAD or OPTIONS** is retried freely; any other method (POST, PATCH, PUT, DELETE) only when it carries an `Idempotency-Key` header, which the retry resends unchanged, so `withIdempotency` runs the action once and replays the stored answer. A write without a key is never retried, and a 4xx (including 409 and 429) or a 500 is never retried. A request can opt out with `retry: false` or set its own count with `retry: n`.

Tested (`src/lib/client-retry.test.ts`, 12 tests) against a real local HTTP server that drops the connection or answers 502, 503 or 504 and then recovers: reads recover, a keyed POST is sent 3 times with the same key, an unkeyed POST is sent once, 4xx and 500 are sent once, and it stops after 3 retries. **Not measured:** the effect on the 0.3 to 0.8% failed writes was not re-run under load, and only the writes that already send a key (submit, approve and reject, withdraw, post a task, pay, dispute, admin withdrawals) benefit; other writes (for example profile edits, chat) are not retried until they send a key. A retry of a keyed write that arrives while the first attempt is still running gets a 409 from the server, which is not retried, so the user may still see an error in that narrow case.

## Not run

Network delay on MongoDB (`tc` or Toxiproxy; the ROADMAP lists it) was not run: it needs more than `docker stop`, `kill`, `pause` and `restart`. Repeats of each scenario (to see run-to-run spread) were not done. Alert delivery (Alertmanager e-mail) was not exercised.
