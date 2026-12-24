import { randomInt } from "node:crypto";
import { Types } from "mongoose";
import { logger } from "@/lib/logger";
import { isEmailVerified } from "@/lib/email-verification";
import { SYSTEM_ACCOUNTS, userAccount } from "@/lib/ledger/accounts";
import { postTransaction } from "@/lib/ledger/post";
import { inLedgerTransaction } from "@/lib/ledger/run";
import { gatherTrustInput } from "@/lib/trust-data";
import DeviceSighting from "@/models/DeviceSighting";
import FraudFlag from "@/models/FraudFlag";
import Payment from "@/models/Payment";
import PayoutAccount from "@/models/PayoutAccount";
import Referral, { type IReferralDoc } from "@/models/Referral";
import User from "@/models/User";

const log = logger.child({ module: "referrals" });

/** Coins each side gets, from system:promotions. */
export const REFERRAL_REWARD_COINS = 20;
/** A referred worker must have this many approved submissions from buyers not linked to them. */
export const WORKER_QUALIFY_APPROVALS = 5;
/** The reward is held this long after qualifying, so abuse can still be caught before any coin moves. */
export const HOLD_MS = 7 * 24 * 3600 * 1000;
/** Rewards paid per referrer per calendar month (UTC). */
export const MONTHLY_CAP = 10;

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no 0/O or 1/I

function newCode(): string {
  return Array.from({ length: 8 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");
}

/** The user's referral code, created on first use. */
export async function ensureReferralCode(userId: string): Promise<string | null> {
  const user = await User.findById(userId).select("referralCode").lean();
  if (!user) return null;
  if (user.referralCode) return user.referralCode;
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = newCode();
    try {
      const res = await User.updateOne({ _id: userId, referralCode: { $exists: false } }, { $set: { referralCode: code } });
      if (res.modifiedCount === 0) return (await User.findById(userId).select("referralCode").lean())?.referralCode ?? null; // set by a parallel call
      return code;
    } catch (err) {
      if ((err as { code?: number }).code !== 11000) throw err; // the code was taken: try another
    }
  }
  return null;
}

/**
 * Called at sign-up. Remembers who referred the new account, once: `referredBy` is only ever set
 * when it is empty and there is one referral per referred account. A code that matches nobody is
 * ignored (it must never stop a sign-up). Nobody can refer themselves: the account is brand new.
 */
export async function attachReferral(newUserId: string, role: "worker" | "buyer", codeRaw: string | undefined): Promise<boolean> {
  try {
    const code = codeRaw?.trim().toUpperCase();
    if (!code || !/^[A-Z0-9]{4,32}$/.test(code)) return false;
    const referrer = await User.findOne({ referralCode: code, status: "active" }).select("_id").lean();
    if (!referrer || String(referrer._id) === newUserId) return false;
    const set = await User.updateOne({ _id: newUserId, referredBy: { $exists: false } }, { $set: { referredBy: referrer._id } });
    if (set.modifiedCount === 0) return false;
    await Referral.create({ referrerId: referrer._id, referredId: new Types.ObjectId(newUserId), referredRole: role });
    return true;
  } catch (err) {
    log.warn({ err, newUserId }, "could not attach referral");
    return false;
  }
}

/**
 * Why a referral must not pay, or null when nothing was found. Looks for the signs of one person
 * on both sides: a shared device, a shared payout number, or either account suspended or flagged.
 * The reason is kept for admins and never shown to the users.
 */
export async function blockReason(referral: Pick<IReferralDoc, "referrerId" | "referredId">): Promise<string | null> {
  const [a, b] = [referral.referrerId, referral.referredId];
  const users = await User.find({ _id: { $in: [a, b] } }).select("status").lean();
  if (users.length < 2) return "account_missing";
  if (users.some((u) => u.status !== "active")) return "account_suspended";

  const flagged = await FraudFlag.exists({ userId: { $in: [a, b] }, type: { $ne: "task_policy" }, status: { $in: ["open", "confirmed"] } });
  if (flagged) return "fraud_flag";
  const linked = await FraudFlag.exists({ status: { $ne: "dismissed" }, type: { $in: ["shared_device", "self_dealing"] }, $or: [{ userId: a, "evidence.otherUserId": b }, { userId: b, "evidence.otherUserId": a }] });
  if (linked) return "linked_accounts";

  const devices = await DeviceSighting.find({ userId: a }).distinct("deviceId");
  if (devices.length && (await DeviceSighting.exists({ userId: b, deviceId: { $in: devices } }))) return "shared_device";

  const payouts = await PayoutAccount.find({ userId: String(a) }).select("paymentSystem accountNumber").lean();
  for (const p of payouts) {
    if (await PayoutAccount.exists({ userId: String(b), paymentSystem: p.paymentSystem, accountNumber: p.accountNumber })) return "shared_payout";
  }
  return null;
}

/** Whether the referred account has done real activity: 5 approved submissions (a worker), or a first paid top-up (a buyer). */
export async function hasQualified(referral: Pick<IReferralDoc, "referredId" | "referredRole">): Promise<boolean> {
  if (referral.referredRole === "buyer") return Boolean(await Payment.exists({ userId: referral.referredId, status: "success" }));
  // Approvals from a buyer linked to the worker are left out by gatherTrustInput.
  const input = await gatherTrustInput(String(referral.referredId));
  return (input?.approvedTotal ?? 0) >= WORKER_QUALIFY_APPROVALS;
}

/** The first moment of the calendar month (UTC), as the monthly cap counts it. */
export function monthStart(now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
}

export interface ProcessResult {
  qualified: number;
  paid: number;
  blocked: number;
}

/**
 * One pass, run by the sweep (safe to run twice at once, and to end early with `outOfTime`):
 * 1. a pending referral that now has a block reason is blocked for good;
 * 2. a pending referral that qualifies starts a 7-day hold;
 * 3. a held referral whose hold is over is checked again, and if still clean and under the monthly cap
 *    both sides get coins from system:promotions through the ledger, exactly once.
 */
export async function processReferrals(now = new Date(), outOfTime?: () => boolean): Promise<ProcessResult> {
  const result: ProcessResult = { qualified: 0, paid: 0, blocked: 0 };

  const pending = await Referral.find({ status: "pending" }).sort({ createdAt: 1 }).limit(500);
  for (const r of pending) {
    if (outOfTime?.()) return result;
    const reason = await blockReason(r);
    if (reason) {
      if ((await Referral.updateOne({ _id: r._id, status: "pending" }, { $set: { status: "blocked", blockReason: reason } })).modifiedCount) result.blocked++;
      continue;
    }
    if (await hasQualified(r)) {
      const upd = await Referral.updateOne({ _id: r._id, status: "pending" }, { $set: { status: "qualified", qualifiedAt: now, payableAt: new Date(now.getTime() + HOLD_MS) } });
      if (upd.modifiedCount) result.qualified++;
    }
  }

  const due = await Referral.find({ status: "qualified", payableAt: { $lte: now } }).sort({ payableAt: 1 }).limit(200);
  for (const r of due) {
    if (outOfTime?.()) return result;
    // A reward waits (it is not refused) until both people have confirmed their address.
    const unverified = await User.find({ _id: { $in: [r.referrerId, r.referredId] } }).select("emailVerifiedAt emailVerificationRequired").lean();
    if (unverified.some((u) => !isEmailVerified(u))) continue;
    const reason = await blockReason(r);
    const paidThisMonth = reason ? 0 : await Referral.countDocuments({ referrerId: r.referrerId, status: "paid", paidAt: { $gte: monthStart(now) } });
    const final = reason ?? (paidThisMonth >= MONTHLY_CAP ? "monthly_cap" : null);
    if (final) {
      if ((await Referral.updateOne({ _id: r._id, status: "qualified" }, { $set: { status: "blocked", blockReason: final } })).modifiedCount) result.blocked++;
      continue;
    }
    const paid = await payOut(r._id, r.referrerId, r.referredId, now);
    if (paid) result.paid++;
  }
  return result;
}

/** Marks the referral paid and posts the coins in one transaction; a second concurrent call finds it already paid and does nothing. */
async function payOut(id: Types.ObjectId, referrerId: Types.ObjectId, referredId: Types.ObjectId, now: Date): Promise<boolean> {
  return inLedgerTransaction(async (session) => {
    const flipped = await Referral.updateOne({ _id: id, status: "qualified" }, { $set: { status: "paid", paidAt: now, rewardCoins: REFERRAL_REWARD_COINS } }, { session });
    if (flipped.modifiedCount !== 1) return false;
    await postTransaction(
      {
        type: "referral_reward",
        idempotencyKey: `referral:${id}`,
        entries: [
          { accountId: SYSTEM_ACCOUNTS.PROMOTIONS, amount: -2 * REFERRAL_REWARD_COINS },
          { accountId: userAccount(referrerId), amount: REFERRAL_REWARD_COINS },
          { accountId: userAccount(referredId), amount: REFERRAL_REWARD_COINS },
        ],
        meta: { userId: String(referrerId), note: `referral ${id}: referred ${referredId}` },
        createdBy: "system",
      },
      session,
    );
    return true;
  });
}

export interface ReferralSummary {
  code: string;
  invited: number;
  qualified: number;
  paid: number;
  coinsEarned: number;
}

/** What a user sees about their own referrals. Block reasons are never included. */
export async function summaryOf(userId: string): Promise<ReferralSummary | null> {
  const code = await ensureReferralCode(userId);
  if (!code) return null;
  const rows = await Referral.find({ referrerId: userId }).select("status rewardCoins").lean();
  return {
    code,
    invited: rows.length,
    qualified: rows.filter((r) => r.status === "qualified" || r.status === "paid").length,
    paid: rows.filter((r) => r.status === "paid").length,
    coinsEarned: rows.reduce((sum, r) => sum + (r.status === "paid" ? (r.rewardCoins ?? 0) : 0), 0),
  };
}
