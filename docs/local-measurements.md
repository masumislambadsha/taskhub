# Measurements on a shared sandbox VM

Everything here was measured on **one shared Firecracker VM with 4 vCPUs (Intel Xeon @ 2.30 GHz) and 15.7 GB RAM** (a sandbox, not the target VPS), with Docker 29.10.0 and the whole stack, the load generators and the monitoring on the same 4 CPUs. Load average at the start of the runs was 0.1 to 5. These numbers say how this code behaves on this machine. They do **not** predict production, and the ROADMAP's target numbers are not claimed as met anywhere except where a line says the measured value meets the literal target (and then it still says where it ran).

Not done: the real VPS, TLS, the domain, the uptime monitor and the old-URL redirect (ROADMAP 4.4). Nothing here ran there.

Stack and tools: the images built from this repository's Dockerfiles (Node 22.23.5), `compose.yml` + `compose.loadtest.yml` (web containers limited to 1 CPU and 1 GB each; the other containers unlimited) + `compose.monitoring.yml`; Nginx 1.30.8, MongoDB 9.0.8 (`mongodb-atlas-local`, a one-node replica set), Redis 7, Prometheus 2.55.1, Grafana 11.3.0, k6 0.54.0, Artillery 2.0.21. Chat and work scenarios use the real code paths and a throwaway database; no payment provider is called.

Data: 10,000 seeded open tasks and 1,000 seeded users (`npm run load:seed`), plus the accounts and 30 tasks each `npm run load:work-setup` creates (the database ended at about 10,500 tasks, 3,000 users, 37,600 submissions and 40,000 ledger transactions after all runs).

## Do the images work?

Built with `docker compose build` (see "Reproducing" for the two sandbox workarounds). All of web, worker and realtime start, pass their own `HEALTHCHECK` and serve traffic through Nginx; `/api/health/ready` reports MongoDB and Redis ok; `/api/metrics` through Nginx is 404 and works with the Bearer token inside the network; Prometheus scrapes all five targets (`up`); Grafana loads the provisioned dashboard. Hardening check: `which npm` finds nothing in the **web** and **worker** images (the Dockerfile hardening works and `node` still runs the healthcheck). The **realtime** image still had npm and unpatched OS packages: its Dockerfile did not have the hardening, and now has the same step (rebuilt, `which npm` finds nothing, healthy). The CI image scan itself was not run here.

## Browse (k6, `load/browse.js`)

Each row is one k6 run: 15 s ramp to the VU count, then 60 s steady (`HOLD=60s PEAK_VUS=<n>`), through Nginx, 2 web containers (or 1: the other stopped). Request mix per iteration: task list page, title search, category filter, task detail, then 1 to 3 s sleep. Thresholds: error rate under 1% and p95 under 300 ms. One run per row, not repeated.

Before the fix (indexes only, every list request also counts all matching tasks):

| Web instances | VUs | Requests/s | p95 | Error rate | Verdict |
|---|---|---|---|---|---|
| 1 | 100 | 168 | 51 ms | 0.00% | pass |
| 1 | 150 | 225 | 210 ms | 0.00% | pass (highest passing) |
| 1 | 200 | 238 | 442 ms | 0.00% | p95 over 300 ms |
| 2 | 150 | 254 | 27 ms | 0.00% | pass |
| 2 | 250 | 380 | 183 ms | 0.00% | pass (highest passing) |
| 2 | 350 | 400 | 455 ms | 0.00% | p95 over 300 ms |

After the fix (the list pages cached in Redis for 15 s, see below):

| Web instances | VUs | Requests/s | p95 | Error rate | Verdict |
|---|---|---|---|---|---|
| 1 | 200 | 327 | 94 ms | 0.00% | pass (highest passing) |
| 1 | 300 | 324 | 583 ms | 0.00% | p95 over 300 ms |
| 1 | 400 | 319 | 833 ms | 0.00% | p95 over 300 ms |
| 2 | 250 | 421 | 23 ms | 0.00% | pass |
| 2 | 350 | 589 | 32 ms | 0.00% | pass (highest passing) |
| 2 | 500 | 637 | 357 ms | 0.00% | p95 over 300 ms |

Highest passing level measured: 1 instance 225 to 327 requests/s, 2 instances 380 to 589 requests/s (before to after). The true limit lies between the passing and the failing row; those points were not probed. The ramp scripts' default 4-stage run (`PEAK_VUS=800`, before the fix) averaged 357 requests/s, p95 906 ms, max 29.9 s, 0.00% failed.

**Where it saturates.** Before the fix: both web containers at their 1 CPU limit (73 to 105%) and MongoDB at 1.0 to 1.4 CPUs (average 104% and 116% at the 2-instance levels of 250 and 350 VUs), on a 4-CPU machine that also runs k6 and Nginx. After the fix: the web containers (83 to 105% of 1 CPU) are the limit and MongoDB is nearly idle (average 5 to 7%). Memory is not a limit (web 175 to 210 MB, MongoDB 720 MB).

**The fix and its before and after.** `explain()` showed each page read only 12 to 125 documents, but every list request also ran `countDocuments(query)` for the `total`: 1.7 ms for all open tasks and 5.6 ms for the title search (a scan of every open task, since the regex is unanchored), on every request. `src/lib/response-cache.ts` caches the raw page and total in Redis for `TASK_LIST_CACHE_SECONDS` (default 15, 0 turns it off), keyed on the filters, sort, page and the worker's device and level targeting; a buyer's own list is never cached; Redis errors fall back to the database. A new task can take up to 15 s to appear in the public list. Effect at 2 instances: highest passing 380 to 589 requests/s, p95 at 350 VUs 455 ms to 32 ms, MongoDB CPU 104% to 6% average. Tests: `src/lib/response-cache.test.ts`.

Instance scaling after the fix: 327 requests/s with 1 instance, 589 with 2 (1.8x), on one machine where both share the same 4 CPUs.

## Work (k6, `load/work.js`): submit and approve through the ledger

`npm run load:work-setup` registers 100 workers and 10 buyers through the real sign-up API, approves the workers in the database, funds the buyers through the ledger, signs everyone in and has the buyers post 30 tasks. k6 then runs one VU per person: each worker submits 25 proofs (2,500 in total), each buyer approves their own pending submissions. 2 web instances.

| Think time between a worker's submissions | Requests/s | Submit p95 | Approve p95 | Error rate | Duration |
|---|---|---|---|---|---|
| 2 s (0.5x to 1.5x) | 37.2 | 464 ms | 337 ms | 0.00% (0 of 5,770) | 150 s |
| 0.1 s | 52.8 | 1,630 ms | 1,143 ms | 0.00% (0 of 5,462) | 100 s |

At 2 s think time the p95 target of 500 ms holds; at 0.1 s it does not (MongoDB peaked at 98% CPU and each web container at 100%). The 2,500 submissions all come from 30 tasks (all workers write to the same 30 escrow accounts), which is a heavier hot spot than real traffic. After the runs the ledger reconcile reported zero mismatches, and the count of `submission_payout` transactions equalled the count of approved submissions with no duplicate idempotency keys. Per-level daily earning caps are lifted in `compose.loadtest.yml` (`EARNING_CAPS`), otherwise a new worker is refused after a few submissions; that refusal is the product working as designed.

## Chat (Artillery, `load/chat.yml`)

`npm run load:chat-setup` writes realtime tokens and conversations for 100 workers. Artillery 2.0.21 ran 340 virtual users over 80 s (20 s at 2 per second, then 60 s at 5 per second), each connecting through Nginx by WebSocket, joining and sending 20 messages one second apart: 7,140 emits (about 74 per second), 0 failed virtual users. 6,366 of the 6,800 messages were saved (the others were refused by the server's limit of 20 messages per 10 s per user, because the 340 virtual users share 100 tokens). All sockets landed on one realtime instance (Nginx hashes the client IP and every client here has the same one); that instance averaged 7.4% CPU, max 25.9%. Artillery's `response_time` for an emit with no acknowledgement is not a delivery latency, so **no chat latency is claimed**. The saturation point of chat was not found.

## Chaos and rolling restart

See [chaos.md](chaos.md).

## Dashboard under load

![Grafana dashboard during a k6 work run and an Artillery chat run](screenshots/grafana-under-load.png)

A real screenshot (Playwright, Chromium) of the provisioned `TaskHub overview` dashboard, taken at 16:50:47 UTC, 80 s into a combined run: the k6 work scenario (100 workers and 10 buyers) and the Artillery chat scenario (100 sockets) at the same time. The left part of each panel is the end of the previous run. The error-rate panel says "No data" because there were no 5xx responses. The browse requests do not appear in the request panels: `GET /api/v1/tasks` is not wrapped in the request logger that feeds the metrics. The file was only palette-compressed (PNG, 67 KB), not edited.

## Backup and restore drill (deploy/README.md), run locally

Run on 2026-12-09 with the real `scripts/backup-mongo.sh` and `scripts/restore-mongo.sh`, the real `mongodump` and `mongorestore` 100.20.1 (run inside the MongoDB containers through small wrapper programs) and a stand-in `aws` command that copies to a local directory. A real bucket was **not** tested.

| Step | Result |
|---|---|
| Source database | 27 collections, 353,702 documents, about 187 MB of data, ledger reconcile ok in 1.9 s |
| `backup-mongo.sh` (dump, size check, upload) | 1.5 s, 17.8 MB archive (gzip) |
| `restore-mongo.sh latest` into a second, fresh MongoDB server | 5.9 s, 353,702 documents restored |
| `npm run ledger:reconcile` on the restored database | `ok`, zero mismatches, 1.7 s |
| Counts, source vs restored | users 2,980 / 2,980; tasks 10,540 / 10,540; submissions 37,598 / 37,598; ledger_transactions 40,156 / 40,156; ledger_accounts 542 / 542 |

**The first attempt restored nothing.** `restore-mongo.sh` passed the URI with the database name (`.../taskhub_restore_test`) to `mongorestore`, which reads that name as a filter; the archive holds the database `taskhub`, so it printed "0 document(s) restored successfully" and exited 0, and the documented next step (`ledger:reconcile` on the empty database) would have passed on nothing. Fixed: the script now maps the namespaces itself (`--nsFrom` and `--nsTo`, source database from `RESTORE_SOURCE_DB`, default `taskhub`), refuses a URI without a database name and fails if mongorestore reports 0 documents (tests in `src/lib/backup-scripts.test.ts`). The timings above are from the fixed script. The restore was also never pointed at a database with data it could overwrite: the target was a separate fresh server.

## Reproducing in this sandbox (Docker Hub rate-limited, GitHub downloads blocked)

Images come from mirrors and are re-tagged to the names the compose files use:

```bash
for i in library/node:22-slim library/nginx:stable-alpine prom/prometheus:v2.55.1 prom/alertmanager:v0.27.0 \
         grafana/grafana:11.3.0 grafana/k6:0.54.0 mongodb/mongodb-atlas-local artilleryio/artillery:2.0.21; do
  docker pull mirror.gcr.io/$i && docker tag mirror.gcr.io/$i ${i#library/}
done
docker pull mirror.gcr.io/library/redis:7-alpine && docker tag mirror.gcr.io/library/redis:7-alpine redis:7-alpine
```

Two sandbox-only workarounds, kept out of the repository's compose files: (1) the build containers have no network of their own and the sandbox proxy re-signs TLS, so build with `build.network: host` in an override file and use a local `node:22-slim` that already trusts the proxy's CA (`FROM mirror.gcr.io/library/node:22-slim`, copy the CA file, set `NODE_EXTRA_CA_CERTS`, tag it `node:22-slim`); (2) the Docker daemon runs without iptables NAT, which does not matter once the images are built.

Then, from the repository root (copy `.env.example` to `.env` and fill `NEXTAUTH_SECRET`, `SOCKET_JWT_SECRET`, `MFA_ENCRYPTION_KEY`, `METRICS_TOKEN`, `GRAFANA_ADMIN_PASSWORD`; write `METRICS_TOKEN` to `monitoring/secrets/metrics-token` and anything to `monitoring/secrets/smtp-password`):

```bash
# an override file with mongo: ports: ["127.0.0.1:27017:27017"], and build.network: host for web1, web2, worker, realtime1, realtime2
docker compose -f compose.yml -f compose.loadtest.yml -f compose.monitoring.yml -f override.yml --profile monitoring up -d --build --wait

export MONGODB_URI='mongodb://localhost:27017/taskhub?directConnection=true'
npm run load:seed                       # 1,000 users, 10,000 tasks
# browse (k6 runs in the compose network; one steady level per run)
docker compose ... --profile loadtest run --rm -e PEAK_VUS=250 -e HOLD=60s k6 run /load/browse.js
# work: point BASE_URL at one web container directly (Nginx would give every login the same IP and hit the 30 per 15 minute login limit)
BASE_URL=http://$(docker inspect -f '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}' taskhub-web1-1):3000 npm run load:work-setup
docker compose ... --profile loadtest run --rm -e SUBMITS=25 -e THINK=2 -e DURATION=150s k6 run /load/work.js
# chat (tokens last 10 minutes: run chat-setup right before)
BASE_URL=http://<web1 container IP>:3000 npm run load:chat-setup
docker compose ... --profile loadtest run --rm artillery run /load/chat.yml
npm run ledger:reconcile                # after every run
```

The chaos scenarios are `docker stop`, `docker kill`, `docker pause` and `docker restart` on one container while `load/work.js` runs with `-e LOGFAIL=1` (one `FAIL <epoch ms> <name> <status>` line per failed request), with `npm run ledger:reconcile` before and after. The rolling restart used `deploy/deploy.sh` with `compose.prod.yml` and the images tagged `local/taskhub-*:v1` and `:v2` (`DOCKERHUB_USERNAME=local SKIP_PULL=1`), a MongoDB container as `MONGODB_URI`, and Nginx in a container with host networking using `deploy/nginx/taskhub.conf` (only `listen 80` changed to `8080`). The restore drill is in the section above (`FAKE`-aws and `mongodump` wrappers were small shell scripts; the real scripts and tools did the work).
