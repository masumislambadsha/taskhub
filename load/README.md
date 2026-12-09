# Load tests

Scenarios (see ROADMAP.md 2.5):

| Scenario | Tool | File | Status |
|---|---|---|---|
| Browse (list, search, filter, detail) | k6 | `browse.js` | run (`HOLD=60s PEAK_VUS=<n>` for one steady level, no `HOLD` for the ramp) |
| Chat (Socket.io messages) | Artillery | `chat.yml` | run; needs `chat-users.csv` from `npm run load:chat-setup` |
| Work (submit and approve, ledger transactions) | k6 | `work.js` | run; needs `load/.work-sessions.json` from `npm run load:work-setup` |

Seed realistic data first: `npm run seed` for the base data, then `npm run load:seed` for 1,000 users and 10,000 tasks.

## Results

Measured on a shared sandbox VM (4 CPUs, 15.7 GB RAM), not the target VPS, with the load generator on the same machine. One run per row, not repeated. Full tables, the fix story and the exact commands: [docs/local-measurements.md](../docs/local-measurements.md).

| Scenario | Web instances | Requests/s | p95 | Error rate | Hardware |
|---|---|---|---|---|---|
| Browse, highest passing level, before the list cache | 1 | 225 | 210 ms | 0.00% | sandbox VM, 4 CPUs |
| Browse, highest passing level, before the list cache | 2 | 380 | 183 ms | 0.00% | sandbox VM, 4 CPUs |
| Browse, highest passing level, with the list cache | 1 | 327 | 94 ms | 0.00% | sandbox VM, 4 CPUs |
| Browse, highest passing level, with the list cache | 2 | 589 | 32 ms | 0.00% | sandbox VM, 4 CPUs |
| Work (2,500 submissions and approvals), 2 s think time | 2 | 37 | submit 464 ms, approve 337 ms | 0.00% | sandbox VM, 4 CPUs |
| Work, 0.1 s think time | 2 | 53 | submit 1,630 ms, approve 1,143 ms | 0.00% | sandbox VM, 4 CPUs |
| Chat (340 virtual users, 20 messages each) | 2 realtime | about 74 messages/s | not measured | 0 failed users | sandbox VM, 4 CPUs |

Running them: `docker compose -f compose.yml -f compose.loadtest.yml --profile loadtest run --rm -e PEAK_VUS=250 -e HOLD=60s k6 run /load/browse.js`. For the work and chat scenarios, run `npm run load:work-setup` (and `npm run load:chat-setup` right before chat, the tokens last 10 minutes) with `BASE_URL` pointing at one web container directly, not at Nginx: behind Nginx every login comes from the same IP and the login limit (30 per 15 minutes per IP) stops the setup. `compose.loadtest.yml` lifts the per-level daily earning cap (`EARNING_CAPS`) so the workers are not refused after a few submissions; do not copy that to production.
