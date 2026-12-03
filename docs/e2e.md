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

## What is not covered, and shortcuts taken

- The admin screens need two-factor, which the e2e stack turns off (`MFA_ENFORCED=false`), so approving a worker is done in the database instead of through the admin page. The admin 2FA flow, withdrawals with the emailed link, auto-approve timing, disputes and the rate-limit message have no browser test yet.
- Buyer top-up through a fake payment provider does not exist; buyers start with 50 coins. Tasks are created through the API (the form's category dropdown is a HeroUI control that is not driven yet); login, sign-in state, the worker's submission form, the buyer's review and the chat go through the real UI.
- The nightly real Stripe test-mode payment is not set up.

## Notes from building them

Each simulated person gets their own `X-Real-IP`, as real people have, so the per-IP login limit (30 per 15 minutes) is not shared between them; the limits stay switched on. Data is unique per run, so repeats and reruns do not depend on each other.

## Results

Run 10 times in a row (`--repeat-each=10`, 30 test runs) against the dev server on the machine this was built on: 30 passed. Against a production build, one run of all three passed. CI runs them once per push; no CI history exists yet, so the "10 in a row in CI" target is not met or measured.

Bugs these tests found while being written, all fixed: the proof-links field of the worker's submission form rendered no input (react-hook-form cannot field-array plain strings), so a worker could not enter the proof the API requires; and presence was not shown after the first message of a new conversation (a stale cached partner list on the realtime server).
