import Referral, { type IReferralDoc, type ReferralStatus } from "@/models/Referral";
import User from "@/models/User";
import { HOLD_MS, monthStart, MONTHLY_CAP, REFERRAL_REWARD_COINS, WORKER_QUALIFY_APPROVALS } from "@/lib/referrals";

/** What the admin page for the referral programme (`/admin/referrals`) reads. Nothing here changes anything. */

const PER_PAGE = 25;

export interface ReferralRow {
  id: string;
  /** `name` is null when the account was deleted. */
  referrer: { id: string; name: string | null };
  referred: { id: string; name: string | null };
  referredRole: IReferralDoc["referredRole"];
  status: ReferralStatus;
  blockReason?: string;
  invitedAt: string;
  /** When the wait ends, for a reward on hold. */
  payableAt?: string;
  paidAt?: string;
}

export interface ReferralReport {
  byStatus: Partial<Record<ReferralStatus, number>>;
  /** The reasons, the most common one first. */
  blocked: { reason: string; count: number }[];
  /** Coins for both people together. `onHold` is what the rewards on hold will cost if nothing speaks against them. */
  coins: { paid: number; paidThisMonth: number; onHold: number };
  /** The rules in numbers, so that the page explains what the code does. */
  rules: { rewardCoins: number; workerApprovals: number; holdDays: number; monthlyCap: number };
}

export async function referralReport(now = new Date()): Promise<ReferralReport> {
  const both = { $multiply: ["$rewardCoins", 2] };
  const [statuses, blocked, [paid]] = await Promise.all([
    Referral.aggregate<{ _id: ReferralStatus; n: number }>([{ $group: { _id: "$status", n: { $sum: 1 } } }]),
    Referral.aggregate<{ _id: string | null; n: number }>([{ $match: { status: "blocked" } }, { $group: { _id: "$blockReason", n: { $sum: 1 } } }, { $sort: { n: -1, _id: 1 } }]),
    Referral.aggregate<{ all: number; month: number }>([
      { $match: { status: "paid" } },
      { $group: { _id: null, all: { $sum: both }, month: { $sum: { $cond: [{ $gte: ["$paidAt", monthStart(now)] }, both, 0] } } } },
    ]),
  ]);
  const byStatus: ReferralReport["byStatus"] = Object.fromEntries(statuses.map((s) => [s._id, s.n]));
  return {
    byStatus,
    blocked: blocked.map((b) => ({ reason: b._id ?? "unknown", count: b.n })),
    coins: { paid: paid?.all ?? 0, paidThisMonth: paid?.month ?? 0, onHold: (byStatus.qualified ?? 0) * REFERRAL_REWARD_COINS * 2 },
    rules: { rewardCoins: REFERRAL_REWARD_COINS, workerApprovals: WORKER_QUALIFY_APPROVALS, holdDays: HOLD_MS / 86_400_000, monthlyCap: MONTHLY_CAP },
  };
}

/** The invitations that led to a sign-up, newest first. */
export async function listReferrals({ status, page = 1 }: { status?: ReferralStatus; page?: number }): Promise<{ items: ReferralRow[]; page: number; pages: number }> {
  const filter = status ? { status } : {};
  const [rows, total] = await Promise.all([
    Referral.find(filter)
      .sort({ _id: -1 })
      .skip((page - 1) * PER_PAGE)
      .limit(PER_PAGE)
      .lean(),
    Referral.countDocuments(filter),
  ]);
  const users = await User.find({ _id: { $in: rows.flatMap((r) => [r.referrerId, r.referredId]) } }).select("name").lean();
  const names = new Map(users.map((u) => [String(u._id), u.name]));
  const person = (id: unknown) => ({ id: String(id), name: names.get(String(id)) ?? null });
  return {
    items: rows.map((r) => ({
      id: String(r._id),
      referrer: person(r.referrerId),
      referred: person(r.referredId),
      referredRole: r.referredRole,
      status: r.status,
      blockReason: r.blockReason,
      invitedAt: r.createdAt.toISOString(),
      payableAt: r.payableAt?.toISOString(),
      paidAt: r.paidAt?.toISOString(),
    })),
    page,
    pages: Math.ceil(total / PER_PAGE),
  };
}
