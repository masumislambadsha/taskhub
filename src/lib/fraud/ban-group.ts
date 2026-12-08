import mongoose, { Types } from "mongoose";
import { recordAudit, type AuditContext } from "@/lib/audit";
import { inLedgerTransaction } from "@/lib/ledger/run";
import { isAdminRole } from "@/lib/roles";
import FraudFlag from "@/models/FraudFlag";
import User from "@/models/User";
import Withdrawal, { RESERVED_STATUSES } from "@/models/Withdrawal";

/** A group larger than this is refused: it is more likely a mistake than one person, and a person should look. */
export const MAX_GROUP_ACCOUNTS = 25;

export type BanGroupResult =
  | {
      ok: true;
      /** Every account in the group, including ones that were already suspended or skipped. */
      accounts: number;
      suspended: number;
      /** Admin accounts are never suspended by this action. */
      skippedAdmins: number;
      frozenWithdrawals: number;
      confirmedFlags: number;
    }
  | { ok: false; reason: "not_found" | "not_account_flag" | "group_too_large" | "includes_actor" };

/**
 * The accounts linked to this flag: its two accounts, plus every account joined to them through
 * other account-level flags that were not dismissed (a dismissed pair is not a link), followed
 * until nothing new is found.
 */
async function groupOf(flag: { userId: Types.ObjectId; evidence: { otherUserId?: Types.ObjectId } }): Promise<Set<string> | null> {
  const seen = new Set<string>([String(flag.userId)]);
  if (flag.evidence.otherUserId) seen.add(String(flag.evidence.otherUserId));
  let frontier = [...seen];
  while (frontier.length) {
    const ids = frontier.map((id) => new Types.ObjectId(id));
    const links = await FraudFlag.find({
      accountLevel: true,
      status: { $ne: "dismissed" },
      $or: [{ userId: { $in: ids } }, { "evidence.otherUserId": { $in: ids } }],
    })
      .select("userId evidence.otherUserId")
      .limit(MAX_GROUP_ACCOUNTS * 20)
      .lean();
    frontier = [];
    for (const l of links) {
      for (const id of [String(l.userId), l.evidence?.otherUserId ? String(l.evidence.otherUserId) : null]) {
        if (id && !seen.has(id)) {
          seen.add(id);
          frontier.push(id);
        }
      }
    }
    if (seen.size > MAX_GROUP_ACCOUNTS) return null;
  }
  return seen;
}

/**
 * "Ban the group and freeze withdrawals" (roadmap 3.2): for an account-level fraud flag,
 * suspends every linked account, freezes their open withdrawals and marks their open flags
 * confirmed, all in one transaction with an audit entry per change.
 *
 * Freezing moves no money: the coins of a frozen withdrawal stay in `system:payouts_pending`
 * (reconciliation still balances), and the withdrawal can no longer be confirmed, approved
 * or paid. An admin can still reject it, which returns the coins through the normal flow.
 * Admin accounts in the group are skipped, and a group containing the acting admin is refused.
 * Running it again changes nothing that is already done.
 */
export async function banGroupAndFreeze(args: { flagId: string; actorId: string; audit: AuditContext }): Promise<BanGroupResult> {
  const { flagId, actorId, audit } = args;
  if (!mongoose.isValidObjectId(flagId)) return { ok: false, reason: "not_found" };
  const flag = await FraudFlag.findById(flagId).lean();
  if (!flag) return { ok: false, reason: "not_found" };
  if (!flag.accountLevel) return { ok: false, reason: "not_account_flag" };
  const group = await groupOf(flag);
  if (!group) return { ok: false, reason: "group_too_large" };
  if (group.has(actorId)) return { ok: false, reason: "includes_actor" };
  const ids = [...group].map((id) => new Types.ObjectId(id));
  const reason = `linked accounts banned from fraud flag ${flagId}`;

  return inLedgerTransaction(async (session): Promise<BanGroupResult> => {
    const users = await User.find({ _id: { $in: ids } }).select("role status").session(session).lean();
    const targets = users.filter((u) => !isAdminRole(u.role));
    const skippedAdmins = users.length - targets.length;

    let suspended = 0;
    for (const u of targets) {
      if (u.status === "suspended") continue;
      await User.updateOne({ _id: u._id, status: { $ne: "suspended" } }, { $set: { status: "suspended" } }, { session });
      await recordAudit(
        audit,
        { action: "user.suspend", targetType: "user", targetId: String(u._id), before: { status: u.status }, after: { status: "suspended" }, reason },
        session,
      );
      suspended += 1;
    }

    const targetIds = targets.map((u) => u._id);
    const open = await Withdrawal.find({ workerId: { $in: targetIds }, status: { $in: RESERVED_STATUSES }, frozenAt: { $exists: false } })
      .select("workerId coinRequested status")
      .session(session)
      .lean();
    const now = new Date();
    for (const w of open) {
      await Withdrawal.updateOne(
        { _id: w._id, frozenAt: { $exists: false } },
        { $set: { frozenAt: now, frozenBy: actorId, freezeReason: reason } },
        { session },
      );
      await recordAudit(
        audit,
        {
          action: "withdrawal.freeze",
          targetType: "withdrawal",
          targetId: String(w._id),
          before: { status: w.status },
          after: { status: w.status, frozen: true, coins: w.coinRequested, workerId: String(w.workerId) },
          reason,
        },
        session,
      );
    }

    const flags = await FraudFlag.find({
      accountLevel: true,
      status: "open",
      $or: [{ userId: { $in: ids } }, { "evidence.otherUserId": { $in: ids } }],
    })
      .select("type")
      .session(session)
      .lean();
    for (const f of flags) {
      await FraudFlag.updateOne({ _id: f._id, status: "open" }, { $set: { status: "confirmed", reviewedBy: actorId, reviewedAt: now } }, { session });
      await recordAudit(audit, { action: "fraud_flag.confirmed", targetType: "fraud_flag", targetId: String(f._id), after: { status: "confirmed", type: f.type } }, session);
    }

    await recordAudit(
      audit,
      {
        action: "fraud_group.ban",
        targetType: "fraud_flag",
        targetId: flagId,
        after: {
          accounts: users.map((u) => String(u._id)),
          suspended,
          skippedAdmins,
          frozenWithdrawals: open.length,
          confirmedFlags: flags.length,
        },
        reason,
      },
      session,
    );
    return { ok: true, accounts: users.length, suspended, skippedAdmins, frozenWithdrawals: open.length, confirmedFlags: flags.length };
  });
}
