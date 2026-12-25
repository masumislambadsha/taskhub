import { createHash } from "node:crypto";
import mongoose, { Types } from "mongoose";
import { recordAudit, type AuditContext } from "@/lib/audit";
import { inLedgerTransaction } from "@/lib/ledger/run";
import { queueNotification } from "@/lib/outbox";
import { isAdminRole } from "@/lib/roles";
import AuditLog from "@/models/AuditLog";
import DeviceSighting from "@/models/DeviceSighting";
import FraudFlag from "@/models/FraudFlag";
import Submission from "@/models/Submission";
import User from "@/models/User";
import Withdrawal, { RESERVED_STATUSES } from "@/models/Withdrawal";

/**
 * The accounts behind a "linked accounts" flag (roadmap 3.2): `linkedGroup` shows them to an admin, `answerGroup` does
 * one thing with all of them.
 */

/** A group larger than this is refused: it is more likely a mistake than one person, and a person should look. */
export const MAX_GROUP_ACCOUNTS = 25;

export interface LinkedAccount {
  _id: string;
  name: string;
  email: string;
  role: string;
  status: string;
  coins: number;
  joinedAt: string;
  /** Open withdrawals that are not frozen yet. */
  withdrawals: { count: number; coins: number };
  /** When an admin last warned this account. */
  warnedAt?: string;
}

export interface LinkedGroup {
  /** Stands for exactly these accounts and flags. An answer names it, so it only ever concerns what the admin saw. */
  state: string;
  /** The oldest account first. */
  accounts: LinkedAccount[];
  /** Devices that more than one of them used. The records are deleted 90 days after the last use. */
  devices: { shared: number; lastUsed?: string };
  /** Work that a worker of the group sent to a buyer of the group. */
  work: { sent: number; approved: number };
  flags: { open: number; confirmed: number };
}

export type GroupAction = "dismiss" | "warn" | "ban";
export type GroupProblem = "not_found" | "not_account_flag" | "group_too_large" | "group_changed" | "includes_actor";
type Refusal = { ok: false; reason: GroupProblem };

export type GroupResult =
  | {
      ok: true;
      /** Every account in the group, including ones that were skipped. */
      accounts: number;
      /** The flags between them that this answer changed. */
      flags: number;
      warned?: number;
      suspended?: number;
      /** Admin accounts are never warned or suspended here. */
      skippedAdmins?: number;
      frozenWithdrawals?: number;
    }
  | Refusal;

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

async function idsBehind(flagId: string): Promise<{ ok: true; ids: Types.ObjectId[] } | Refusal> {
  const flag = mongoose.isValidObjectId(flagId) ? await FraudFlag.findById(flagId).lean() : null;
  if (!flag) return { ok: false, reason: "not_found" };
  if (!flag.accountLevel) return { ok: false, reason: "not_account_flag" };
  const group = await groupOf(flag);
  return group ? { ok: true, ids: [...group].map((id) => new Types.ObjectId(id)) } : { ok: false, reason: "group_too_large" };
}

const stateOf = (users: Array<{ _id: Types.ObjectId }>, links: Array<{ _id: Types.ObjectId; status: string }>) =>
  createHash("sha256").update([...users.map((u) => String(u._id)), ...links.map((l) => `${l._id} ${l.status}`)].sort().join()).digest("hex").slice(0, 16);

const linksBetween = (ids: Types.ObjectId[]) => ({ accountLevel: true, userId: { $in: ids }, "evidence.otherUserId": { $in: ids } });
const openWithdrawals = (ids: Types.ObjectId[]) => ({ workerId: { $in: ids }, status: { $in: RESERVED_STATUSES }, frozenAt: { $exists: false } });

/** What an admin looks at before they decide: who the accounts are, and what links them. */
export async function linkedGroup(flagId: string): Promise<({ ok: true } & LinkedGroup) | Refusal> {
  const group = await idsBehind(flagId);
  if (!group.ok) return group;
  const { ids } = group;
  const [users, withdrawals, links, devices, [work]] = await Promise.all([
    User.find({ _id: { $in: ids } }).select("name email role status coins createdAt").sort({ createdAt: 1, _id: 1 }).lean(),
    Withdrawal.aggregate<{ _id: Types.ObjectId; count: number; coins: number }>([
      { $match: openWithdrawals(ids) },
      { $group: { _id: "$workerId", count: { $sum: 1 }, coins: { $sum: "$coinRequested" } } },
    ]),
    FraudFlag.find(linksBetween(ids)).select("status").lean(),
    DeviceSighting.aggregate<{ lastUsed: Date }>([
      { $match: { userId: { $in: ids } } },
      { $group: { _id: "$deviceId", accounts: { $sum: 1 }, lastUsed: { $max: "$lastSeen" } } },
      { $match: { accounts: { $gte: 2 } } },
      { $sort: { lastUsed: -1 } },
    ]),
    Submission.aggregate<{ sent: number; approved: number }>([
      { $match: { workerId: { $in: ids }, taskBuyerId: { $in: ids } } },
      { $group: { _id: null, sent: { $sum: 1 }, approved: { $sum: { $cond: [{ $eq: ["$status", "approved"] }, 1, 0] } } } },
    ]),
  ]);
  const open = new Map(withdrawals.map((w) => [String(w._id), { count: w.count, coins: w.coins }]));
  // Who was warned, and when, stands in the audit log. The last warning wins.
  const warnings = await AuditLog.find({ targetType: "fraud_flag", targetId: { $in: links.map((l) => String(l._id)) }, action: "fraud_group.warn" }).sort({ createdAt: 1 }).lean();
  const warned = new Map(warnings.flatMap((w) => ((w.after as { warned: string[] }).warned).map((id) => [id, w.createdAt.toISOString()] as const)));
  return {
    ok: true,
    state: stateOf(users, links),
    accounts: users.map((u) => ({
      _id: String(u._id),
      name: u.name,
      email: u.email,
      role: u.role,
      status: u.status,
      coins: u.coins,
      joinedAt: u.createdAt.toISOString(),
      withdrawals: open.get(String(u._id)) ?? { count: 0, coins: 0 },
      warnedAt: warned.get(String(u._id)),
    })),
    devices: { shared: devices.length, lastUsed: devices[0]?.lastUsed.toISOString() },
    work: { sent: work?.sent ?? 0, approved: work?.approved ?? 0 },
    flags: { open: links.filter((l) => l.status === "open").length, confirmed: links.filter((l) => l.status === "confirmed").length },
  };
}

type Member = { _id: Types.ObjectId; email: string; status: string };
type Step = { members: Member[]; session: mongoose.mongo.ClientSession; audit: AuditContext; actorId: string; now: Date; reason: string };

/** A notice to every account that can still sign in. It does not say which other accounts it is about. */
async function warnAll({ members, session }: Step, cause: string): Promise<string[]> {
  const active = members.filter((m) => m.status !== "suspended");
  for (const m of active) {
    await queueNotification(
      {
        toUserId: String(m._id),
        toEmail: m.email,
        message:
          "It looks like you use more than one account. Only one account per person is allowed, and extra accounts can be suspended. If this is a mistake, please write to support.",
        key: "linkedAccounts",
        actionRoute: "/support",
        type: "warning",
      },
      `linked-accounts:${cause}:${m._id}`,
      session,
    );
  }
  return active.map((m) => String(m._id));
}

/**
 * Suspends the accounts and freezes their open withdrawals. Freezing moves no money: the coins of a frozen withdrawal
 * stay in `system:payouts_pending` (reconciliation still balances), and the withdrawal can no longer be confirmed,
 * approved or paid. An admin can still reject it, which returns the coins through the normal flow.
 */
async function suspendAll({ members, session, audit, actorId, now, reason }: Step): Promise<{ suspended: number; frozenWithdrawals: number }> {
  const active = members.filter((m) => m.status !== "suspended");
  for (const m of active) {
    await User.updateOne({ _id: m._id, status: { $ne: "suspended" } }, { $set: { status: "suspended" } }, { session });
    await recordAudit(
      audit,
      { action: "user.suspend", targetType: "user", targetId: String(m._id), before: { status: m.status }, after: { status: "suspended" }, reason },
      session,
    );
  }
  const open = await Withdrawal.find(openWithdrawals(members.map((m) => m._id))).select("workerId coinRequested status").session(session).lean();
  for (const w of open) {
    await Withdrawal.updateOne({ _id: w._id, frozenAt: { $exists: false } }, { $set: { frozenAt: now, frozenBy: actorId, freezeReason: reason } }, { session });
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
  return { suspended: active.length, frozenWithdrawals: open.length };
}

/**
 * One answer for the whole group behind a flag, in one transaction, with an audit entry per change:
 *
 * - `dismiss`: the flags between the accounts no longer count and never come back for the same pairs. This also takes
 *   back confirmed ones, for people who could explain it.
 * - `warn`: every account gets a notice, and the flags are confirmed.
 * - `ban`: every account is suspended, open withdrawals are frozen, and the flags are confirmed. Running it again
 *   changes nothing that is already done.
 *
 * `state` is what the admin saw: when a flag linked another account to the group in the meantime, or another admin
 * answered, this answer is refused, so nobody is warned or suspended unseen. Admin accounts are skipped, and an admin
 * cannot warn or ban a group that they are in.
 */
export async function answerGroup(args: { flagId: string; action: GroupAction; state: string; actorId: string; audit: AuditContext }): Promise<GroupResult> {
  const { flagId, action, state, actorId, audit } = args;
  const group = await idsBehind(flagId);
  if (!group.ok) return group;
  const { ids } = group;
  if (action !== "dismiss" && ids.some((id) => String(id) === actorId)) return { ok: false, reason: "includes_actor" };

  return inLedgerTransaction(async (session): Promise<GroupResult> => {
    const users = await User.find({ _id: { $in: ids } }).select("email role status").session(session).lean();
    const links = await FraudFlag.find(linksBetween(ids)).select("type status").session(session).lean();
    if (stateOf(users, links) !== state) return { ok: false, reason: "group_changed" };
    const flags = links.filter((l) => l.status === "open" || (action === "dismiss" && l.status === "confirmed"));
    // A ban may come after a warning, when no flag is open any more.
    if (action !== "ban" && flags.length === 0) return { ok: false, reason: "not_found" };

    const now = new Date();
    const members = users.filter((u) => !isAdminRole(u.role));
    const step: Step = { members, session, audit, actorId, now, reason: `linked accounts, from fraud flag ${flagId}` };
    // A flag is open only once, so its id makes the keys of the notices unique.
    const warned = action === "warn" ? await warnAll(step, String(flags[0]._id)) : null;
    const banned = action === "ban" ? await suspendAll(step) : null;

    const status = action === "dismiss" ? "dismissed" : "confirmed";
    await FraudFlag.updateMany({ _id: { $in: flags.map((f) => f._id) } }, { $set: { status, reviewedBy: actorId, reviewedAt: now } }, { session });
    for (const f of flags) {
      await recordAudit(
        audit,
        { action: `fraud_flag.${status}`, targetType: "fraud_flag", targetId: String(f._id), before: { status: f.status }, after: { status, type: f.type } },
        session,
      );
    }

    const result = { flags: flags.length, ...(action !== "dismiss" && { skippedAdmins: users.length - members.length }), ...banned };
    const after = { ...result, accounts: users.map((u) => String(u._id)), ...(warned && { warned }) };
    await recordAudit(audit, { action: `fraud_group.${action}`, targetType: "fraud_flag", targetId: flagId, after, reason: step.reason }, session);
    return { ok: true, accounts: users.length, ...result, ...(warned && { warned: warned.length }) };
  });
}
