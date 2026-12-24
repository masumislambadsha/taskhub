/** Every kind of coin movement. In a file of its own, without the database, because pages list them too. */
export const LEDGER_TX_TYPES = [
  "topup",
  "signup_bonus",
  "referral_reward",
  "weekly_prize",
  "task_fund",
  "task_adjust",
  "task_reprice",
  "task_refund",
  "submission_payout",
  "submission_reject_refund",
  "dispute_won",
  "withdrawal",
  "withdrawal_request",
  "withdrawal_return",
  "withdrawal_paid",
  "admin_adjustment",
  "forfeit",
  "opening",
  "reversal",
] as const;
export type LedgerTxType = (typeof LEDGER_TX_TYPES)[number];
