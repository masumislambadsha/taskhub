# ADR 0004: Rate limits live in Redis (in the database without it), and each one decides what happens when the counters are out of reach

Status: accepted

## Context

Several routes need limits (signing in, signing up, two-factor codes, withdrawals,
submissions, uploads, chat, AI, the public API). With more than one web instance
a counter kept in each process lets a client multiply its allowance by the
number of instances, so the limits must be shared. Redis is already part of the
stack (queues, health checks).

Some of these limits protect money or accounts. Others only protect a service
from being overloaded. They should not all react the same way when the limiter
itself is unavailable.

## Decision

- One config file, `src/lib/rate-limit-config.ts`, holds every limit: the number
  of attempts, the window, and the failure mode. One function, `consume()`,
  counts an attempt; every block is logged (with a hash of the key, never an
  email address).
- Counting is one atomic Redis script (add, and start the window on the first
  hit), so simultaneous requests on different instances cannot both slip under
  the limit. It is a fixed window: simple, cheap, and good enough for
  protection rather than billing. A client can burst up to twice the limit
  across a window edge.
- **If Redis is configured but does not answer:**
  - `closed` (refuse): signing in, signing up, two-factor codes, withdrawals and
    AI. These must never run unchecked: an attacker who can knock Redis over
    must not gain unlimited password guesses or free AI spend.
  - `open` (allow): chat, task submission, uploads and the confirmation-email
    resend. Blocking real workers because a cache is down is worse than the
    abuse it prevents for a few minutes.
  - The answer is flagged `degraded` and logged either way, and a Redis call
    never takes more than a second.
- **If Redis is not configured at all**, that is not "down":
  - A single server (local development) counts in its own memory.
  - On Vercel, where the hosted demo runs without Redis, the database counts
    (added later). Vercel runs several copies of the app and stops them after
    minutes, so a counter in memory began at zero again and again, and "3 a
    day" or "20 AI requests a day" was not a limit. `rate_limits` holds one
    small document per limit and key, counted by one atomic update with the
    clock of the database, with the same fixed window and the same failure
    modes. Its ID contains a hash, never an email or IP address, and a TTL
    index deletes it when the window is over. The price is one write per counted
    request. A copy remembers for a minute that a key is refused, so a flood of
    refused requests is not a flood of writes.
  - Three limits stay in memory there: chat, CSP reports and view events. They
    keep down noise that comes many times a minute, and a write for each would
    cost more than it saves.
  - `RATE_LIMIT_STORE` (`database` or `memory`) overrides the choice. The browser
    tests run with `database`.
- **Client IP:** behind our Nginx only `X-Real-IP` is trusted, because Nginx
  overwrites it. A client can send any `X-Forwarded-For`, so that header is read
  only on Vercel, whose edge writes it. With neither, requests share the bucket
  `unknown`, which is strict, not open.
- **IP limits are generous, account limits strict**, because many mobile users
  in Bangladesh share one carrier IP. Sign-up is limited per IP *and* device.
- **Login** counts every attempt for the account and the IP, including
  attempts on emails that do not exist, so the limit reveals nothing about who
  is registered. A correct password clears the account's count.
- **Many visitors share a demo account at once**, so for the AI features, the
  navigator and support tickets each address has an allowance of its own there
  (`allowanceOf`). The daily AI budget still covers all of them together.
- **Idempotent replays do not count.** Withdrawal and submission limits are
  taken inside the idempotent handler, so a double click answered from the
  stored response does not use up the day's allowance.

## Consequences

- An outage of Redis (or of the database, where it counts) makes sign-in,
  sign-up, two-factor and withdrawals unavailable (with a clear 429 and a short
  `Retry-After`) while chat and submissions keep working. That is deliberate.
- The chat limit is enforced by the realtime server, not these routes.
- Moving to a sliding window or per-plan limits later means changing only
  `ratelimit.ts` and the config.
