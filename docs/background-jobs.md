# Background jobs, with and without a worker process

Some work belongs to no request: approving a submission nobody reviewed for 72 hours, closing a task at its deadline, sending a notice again that failed the first time. TaskHub does this work in one of two ways, with the same code (`src/lib/jobs/`):

- **With Redis (the Docker stacks):** a worker process takes jobs from BullMQ (`src/worker/`).
- **Without Redis (the hosted demo):** the web app does it itself, a little at a time, after ordinary requests and once a day. Vercel's free plan runs functions, not processes, and Render has no free background workers.

`REDIS_URL` decides. When it is set, everything under "Without a worker" below is switched off.

## What is done, and how late it can be

| Work | With the worker | Without a worker |
|---|---|---|
| Approve a submission after 72 hours; end a rejection's 3-day window | on time (a delayed job) | next run |
| End tasks at their deadline (midnight in Dhaka), also blocked ones, and refund the unfilled slots | within 15 minutes | next run |
| Cancel withdrawals not confirmed in 24 hours; remind admins of disputes older than 48 hours; referral rewards | within 15 minutes | next run |
| Notifications and emails | most with the action itself; the others (such as the answer to a worker's application) and retries within 30 seconds | most with the action itself; the others and retries at the next run |
| Webhooks to a buyer's server | within 30 seconds | next run |
| Weekly leaderboard prizes (off by default) | Monday 00:10 in Dhaka | first run of the Dhaka week |
| Screenshot fingerprint, task embedding, AI checks of a task, a proof or an application | a few seconds after the event | right after the response; the next run finds what was missed |
| Help articles into the database | when the worker starts | at the next run, or on the first question if there are none |
| Trust scores, badges, taste profiles, deleting rejected ID documents, deleting day-old API keys and webhooks of the shared demo accounts | within 15 minutes | next run |
| Ledger reconciliation | about once a day | about once a day |

**"Next run"** is at most 15 minutes away while somebody uses the site. A run can only start when a request arrives, so on a quiet site it is as late as the next visitor. The daily call is the backstop: with no visitor at all, work waits up to a day.

Two more things differ from the Docker stack, and did before this: without Redis the notification bell is not pushed to open pages (they ask every 30 seconds), and rate limits are counted in the database instead of Redis ([ADR 0004](adr/0004-rate-limits.md)).

## Without a worker

**What starts a run.** `startDueJobs()` (`src/lib/jobs/after-response.ts`) is called by every page (the root layout), by `GET /api/v1/notifications` (open pages repeat it every 30 seconds) and by `GET /api/v1/tasks`. It uses `after()` from Next.js, so the response is already sent when the work begins, and an error in it is logged and goes nowhere else. A process looks in the database at most once a minute; until then the call only compares two numbers. The second starter is `GET /api/cron/jobs`, called daily at 19:00 UTC (01:00 in Dhaka) by Vercel Cron as written in `vercel.json`.

**One run at a time.** A run takes a lease: one atomic update of the `sweep` document in `job_state`, which succeeds only when no lease is running and the last run started at least 15 minutes ago. However many server instances ask, one gets it. The lease ends by itself after 2 minutes, longer than a function lives, so a run that is killed does not block the next one.

**Steps.** A run goes through the list `WEB_STEPS` (`src/lib/jobs/steps.ts`): what people wait for first (coins, deadlines, then the notices about them), housekeeping and AI last. The list is built from the worker's own sweep, so a step added there is included here. A step that fails is logged and the others go on. Every step works from what the data says is due and changes it conditionally, with the ledger's idempotency keys underneath, so doing it twice, or twice at once, has the effect of doing it once.

**Time.** After 30 seconds no new step or item starts; after 50 the run stops waiting for a step that hangs. The page or route may live for 60 (`maxDuration`). [Vercel's limit on the free plan](https://vercel.com/docs/functions/limitations#max-duration) is 300 seconds, so 60 is well inside it, a stuck run costs little, and about 10 seconds are left for the request that came first. The steps form a ring: when the time is up, the next run starts with the first step this one did not reach, so the ones at the end get their turn. That place is saved before each step starts, so a step that kills the process cannot block the ones behind it either.

**AI.** The AI checks keep their two conditions, a configured model and money left in `AI_DAILY_BUDGET_USD`. A run sends at most 3 items of each kind, only from the last 48 hours, and one item is tried 3 times at most.

**Where it does not run.** Only in production (`NODE_ENV=production`), and on Vercel only in the production deployment. Vercel builds a preview of every pushed branch, and a preview may have the production database: unmerged code must not close tasks or move coins there. Nor does it run while the site is being built, when Next.js renders pages with the production settings already in place.

## Keeping the public demo supplied with tasks (optional)

The login page has a button for a demo worker (`worker@taskhub.com`) and a demo buyer (`buyer@taskhub.com`). Tasks end at their deadline, and the demo worker can only submit to a task that is open, so after a while there is nothing left to try. With `DEMO_KEEP_TASKS=6` the step `demo-tasks` (`src/lib/jobs/demo-tasks.ts`) keeps 6 open tasks that the demo worker has not submitted to yet, and replaces the used ones at the next run.

- **They are ordinary tasks.** They are posted as the demo buyer through the same function as the form: the coins leave the demo buyer's balance and sit in escrow, and the deadline (13 to 15 days ahead) returns what was not used. The texts come from a fixed list of 24 (`demo-task-list.ts`), the least recently used first.
- **Limits.** At most 12 tasks are kept, whatever the variable says, and at most 12 are posted per day (Dhaka time). Nothing is posted that would leave the demo buyer with fewer than 100 coins: then it stops and logs a warning. Coins the demo buyer spends on approved work do not come back by themselves, so it can stop for good until somebody gives that account coins.
- **Only the demo buyer spends and posts.** The job looks up the two addresses exactly, does nothing when one of them is missing, suspended or has another role, and writes to no other account. Anybody can take the tasks, though, not only the demo worker, and is paid from the demo buyer's coins like for any other task. The daily limit is what bounds that: 12 tasks that cost 14 to 36 coins each.
- **Off by default**, also in the Docker stack, where the worker would do it.

## Settings

| Variable | Meaning |
|---|---|
| `REDIS_URL` | Set: the worker does everything and the web app does nothing. Empty: the web app does it. |
| `CRON_SECRET` | Needed for the daily call. Vercel sends it as `Authorization: Bearer <value>` when a variable of this name exists. Without it `/api/cron/jobs` refuses everybody and only visitors start runs. Make one with `openssl rand -hex 32`. On Vercel a new value takes effect with the next deployment. |
| `INLINE_JOBS` | Usually empty. `0` stops the web app from doing the work, `1` makes it do so in development and in previews too. |
| `DEMO_KEEP_TASKS` | For a public demo only: how many open tasks to keep for the demo worker (see above). Empty or `0`: off. |

## How long a run takes

Measured on one machine with the in-memory database and an artificial delay on every reply, on a copy of the live site's nine expired tasks plus ten workers. Vercel and Atlas themselves were not measured.

| Delay per database call | First run (450 calls) | A run with nothing to do (61 calls) |
|---|---|---|
| none | 1.3 s | 0.2 s |
| 20 ms | 9.3 s | 1.4 s |
| 100 ms | out of time after 30 s; the next run did the rest | not measured on its own |

## Is it working?

```bash
curl -s -H "Authorization: Bearer $CRON_SECRET" https://<your site>/api/cron/jobs
```

`{"status":"not_due","nextRunAt":...}` means a run started less than 15 minutes ago. `{"status":"ran","done":[...],"failed":[],"notReached":[]}` is a run that this call started; it answers 500 when a step failed. `{"status":"disabled"}` means that this deployment does not do the work itself. The `sweep` document in the `job_state` collection holds the last run: when, how long, each step, and what went wrong. The app's log has a line per step.

## Good to know

- Vercel calls Cron Jobs a legacy feature in favour of [Schedules](https://vercel.com/docs/schedules) (in beta when this was written), which the free plan may run every 15 minutes. The route would work unchanged (`"path": "/api/cron/jobs", "requestMethod": "GET"`). It would make runs independent of visitors. Any other scheduler that can send a header works as well.
- On the free plan a cron job runs once a day at most (a deployment with a more frequent one fails) and [at any time within its hour](https://vercel.com/docs/schedules/cron-jobs/usage-and-pricing).
- All pages share one time limit on purpose. Vercel packs routes with equal settings into one function, so a `maxDuration` on a few of them would give those their own function and their own cold starts. That is also why the two API routes that start runs do not set one; they have the plan's default of 300 seconds.
- The articles are files, so they must be part of what is deployed: `outputFileTracingIncludes` in `next.config.ts` for the web app, a `COPY` in the `Dockerfile` for the worker. Loading them from a folder without any is refused, because it would otherwise look as if every article had been deleted. That is what happened in the worker image before: it had no articles, and removed the stored ones each time it started.

Tests: `src/lib/jobs/*.test.ts`, `src/lib/help/first-use.test.ts`, and `e2e/inline-jobs.spec.ts` on a production build without Redis. Not tested: a run on Vercel itself.
