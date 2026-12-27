# ADR 0003: A rejected reward is held in the task's escrow until the rejection is final

Status: accepted

## Context

A buyer can reject a worker's submission, and the worker can appeal (roadmap 1.4).
For an appeal to be fair, the reward must still be there when an admin decides:
if a rejection returned the coins to the buyer or reopened the slot at once, a
worker who wins would have to be paid from coins that had already moved on.

## Decision

Rejecting a submission **moves no coins**. The reward stays in the task's escrow
account, counted as *held*, and the slot stays taken (`filledWorkers` does not
drop). The hold ends when it is **settled**, which happens exactly once:

- the worker accepts the rejection (immediately),
- the dispute window ends (3 days, `DISPUTE_WINDOW_MS`, enforced by a
  `dispute-window-<submissionId>` job and a 15-minute sweep as the safety net), or
- an admin decides an appeal, or a check that started without one (see below).

Settling reopens the slot and the reward stays in escrow for it. If the payout
changed in the meantime the buyer is charged or refunded the difference. If no
slot can reopen (the task was deleted, or the buyer lowered the worker count) the
reward is refunded to the buyer. If the payout rose and the buyer cannot afford
it, the reward is refunded and the task loses that slot, because a slot without
funding must never be opened.

## Why not a separate `hold:submission:<id>` account

The roadmap first sketched a ledger account per held submission. The coins would
move escrow → hold on rejection and hold → escrow, worker or buyer on settlement.
That is an extra account kind to create, validate, reconcile and clean up, with
more transactions per rejection, for no extra guarantee: the coins are already
in escrow and the escrow check already says exactly what must be there.

Instead the escrow rule gained one term. A task's escrow must hold
`open slots × reward + pending rewards + held rewards`, where a held reward is a
rejected submission whose `rejectionHold.settledAt` is unset. The nightly
reconciliation, the randomized invariant test and task deletion all use the same
`pendingSubmissionValue`, so they stay consistent.

## Checks without an appeal

Many workers never appeal. When at least 3 rejections of a buyer were decided and
at least half of them were overturned, an admin checks every new rejection of that
buyer. `rejectSubmission` then opens the dispute itself, in the same transaction
(`openedBy: "system"`, `rejectionHold.autoReview`), so the end of the window does
not settle the hold.

- The worker can add their side, once and until the decision, or accept the
  rejection, which ends the check. They keep the 3 days they would have had to
  appeal: until they have written, or that time is over, an admin can decide for
  them but not against them.
- The buyer has 48 hours to answer, counted from the worker's side when there is
  one.
- The result counts for the buyer. Enough upheld rejections end the checks without
  anyone doing anything.
- It never counts against the worker, who did not ask for it: not for the limit of
  3 open appeals, the trust score, the withdrawal checks or the badges.
- With `DISPUTE_WINDOW_MS=0` nothing is held, so nothing is checked.

## Consequences

- The slot reopens up to 3 days after a rejection unless the worker accepts
  sooner. That is the price of a fair appeal.
- No new ledger transaction types: settlement uses the existing
  `task_reprice` and `submission_reject_refund` entries.
- `DISPUTE_WINDOW_MS=0` settles at once, which is how the app behaved before
  disputes and how most tests run.
- Deleting a task during a hold refunds only the open slots; the held reward is
  refunded when the hold settles.
