import mongoose from "mongoose";
import LedgerAccount from "@/models/LedgerAccount";
import LedgerTransaction, { type LedgerTxType } from "@/models/LedgerTransaction";
import User from "@/models/User";
import { SYSTEM_ACCOUNTS, type SystemAccountId } from "./accounts";
import { encodeCursor, olderThan } from "./history";
import { namesOf } from "./names";

/** What the admin ledger page (`/admin/ledger`) reads. Nothing here changes anything. */

export interface TrialBalanceRow {
  /** `users` and `escrow` are the sums of all accounts of that kind; the others are single accounts. */
  account: "users" | "escrow" | SystemAccountId;
  balance: number;
}

export interface TrialBalance {
  rows: TrialBalanceRow[];
  /** Coins only move between accounts, so this is 0 or something is wrong. */
  total: number;
  /** Coins of accounts from before the ledger. They enter it with their next movement (or `npm run ledger:open`). */
  waiting: { users: number; coins: number };
}

const SYSTEM_ORDER = [
  SYSTEM_ACCOUNTS.PAYOUTS_PENDING,
  SYSTEM_ACCOUNTS.ISSUANCE,
  SYSTEM_ACCOUNTS.PROMOTIONS,
  SYSTEM_ACCOUNTS.ADJUSTMENTS,
  SYSTEM_ACCOUNTS.FORFEITED,
  SYSTEM_ACCOUNTS.MIGRATION,
];

/** The balance of every kind of account, read from one snapshot so that a movement in between cannot unbalance it. */
export async function trialBalance(): Promise<TrialBalance> {
  return mongoose.connection.transaction(
    async (session) => {
      const users = await User.aggregate<{ _id: boolean; coins: number; count: number }>([
        { $group: { _id: { $gt: ["$ledgerOpenedAt", null] }, coins: { $sum: "$coins" }, count: { $sum: { $cond: [{ $ne: ["$coins", 0] }, 1, 0] } } } },
      ]).session(session);
      const accounts = await LedgerAccount.aggregate<{ _id: string; balance: number }>([
        { $group: { _id: { $cond: [{ $eq: ["$kind", "escrow"] }, "escrow", "$_id"] }, balance: { $sum: "$balance" } } },
      ]).session(session);

      const balanceOf = (id: string) => accounts.find((a) => a._id === id)?.balance ?? 0;
      const inLedger = users.find((u) => u._id);
      const before = users.find((u) => !u._id);
      const rows: TrialBalanceRow[] = [
        { account: "users", balance: inLedger?.coins ?? 0 },
        { account: "escrow", balance: balanceOf("escrow") },
        ...SYSTEM_ORDER.map((account) => ({ account, balance: balanceOf(account) })),
      ];
      return {
        rows,
        total: rows.reduce((sum, r) => sum + r.balance, 0),
        waiting: { users: before?.count ?? 0, coins: before?.coins ?? 0 },
      };
    },
    { readConcern: { level: "snapshot" } },
  );
}

export interface JournalItem {
  id: string;
  type: LedgerTxType;
  createdAt: string;
  /** `name` is a person's name or a task's title; null for a system account and for something that was deleted. */
  entries: { accountId: string; name: string | null; amount: number }[];
  /** Who caused it; null when the platform did. */
  by: { id: string; name: string | null } | null;
  taskId?: string;
  submissionId?: string;
  paymentId?: string;
  withdrawalId?: string;
  reversalOf?: string;
  note?: string;
}

export interface JournalSearch {
  accountId?: string;
  types?: LedgerTxType[];
  from?: Date;
  to?: Date;
  cursor?: string | null;
  limit?: number;
}

/** The journal, newest first. Throws `InvalidCursorError` for a cursor that is not one of ours. */
export async function searchJournal(search: JournalSearch): Promise<{ items: JournalItem[]; nextCursor: string | null }> {
  const limit = search.limit ?? 25;
  const rows = await LedgerTransaction.find({
    ...(search.accountId && { "entries.accountId": search.accountId }),
    ...(search.types?.length && { type: { $in: search.types } }),
    ...((search.from || search.to) && { createdAt: { ...(search.from && { $gte: search.from }), ...(search.to && { $lte: search.to }) } }),
    ...(search.cursor && olderThan(search.cursor)),
  })
    .sort({ createdAt: -1, _id: -1 })
    .limit(limit + 1)
    .lean();
  const page = rows.slice(0, limit);

  const names = await namesOf([...page.flatMap((r) => r.entries.map((e) => e.accountId)), ...page.map((r) => `user:${r.createdBy}`)]);
  const last = page.at(-1);
  return {
    items: page.map((row) => ({
      id: String(row._id),
      type: row.type,
      createdAt: row.createdAt.toISOString(),
      entries: row.entries.map((e) => ({ accountId: e.accountId, name: names.get(e.accountId) ?? null, amount: e.amount })),
      by: mongoose.isObjectIdOrHexString(row.createdBy) ? { id: row.createdBy, name: names.get(`user:${row.createdBy}`) ?? null } : null,
      ...(row.meta?.taskId && { taskId: row.meta.taskId }),
      ...(row.meta?.submissionId && { submissionId: row.meta.submissionId }),
      ...(row.meta?.paymentId && { paymentId: row.meta.paymentId }),
      ...(row.meta?.withdrawalId && { withdrawalId: row.meta.withdrawalId }),
      ...(row.reversalOf && { reversalOf: String(row.reversalOf) }),
      // An admin writes the reason of a correction for people. The other notes are the system's own, always in English.
      ...(row.type === "admin_adjustment" && row.meta?.note && { note: row.meta.note }),
    })),
    nextCursor: rows.length > limit && last ? encodeCursor(last.createdAt, last._id) : null,
  };
}
