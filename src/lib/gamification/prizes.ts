import { Types } from "mongoose";
import { z } from "zod";
import AppSetting from "@/models/AppSetting";
import User from "@/models/User";
import WeeklyPrizeRun from "@/models/WeeklyPrizeRun";
import { dhakaWeekKey, dhakaWeekStart } from "@/lib/earning-limits";
import { isEmailVerified } from "@/lib/email-verification";
import { pick, recordAudit, SYSTEM_AUDIT, type AuditContext } from "@/lib/audit";
import { SYSTEM_ACCOUNTS, userAccount } from "@/lib/ledger/accounts";
import { postTransaction } from "@/lib/ledger/post";
import { inLedgerTransaction } from "@/lib/ledger/run";
import { queueNotification } from "@/lib/outbox";
import { computeWeeklyLeaderboard } from "./leaderboard";

/**
 * Weekly leaderboard prizes (roadmap 5.4, "optional"). Off until an admin turns them on. When on, the first run after a
 * Dhaka week ends pays the configured coins to the top workers of that week, from `system:promotions` through the ledger.
 * Settings are one `app_settings` document (`_id: "weeklyPrizes"`), edited on /admin/settings with a reason and an audit entry.
 */
export interface PrizeSettings {
  enabled: boolean;
  /** Coins for place 1, 2, 3 and so on. The number of entries is how many workers are paid. Never increasing. */
  prizes: number[];
  /** A worker must have earned at least this many coins that week to be paid at all. */
  minWeeklyCoins: number;
}

export const prizeSchema = z
  .strictObject({
    enabled: z.boolean(),
    prizes: z.array(z.number().int().min(1).max(10_000)).min(1).max(10),
    minWeeklyCoins: z.number().int().min(0).max(100_000),
  })
  .superRefine((v, ctx) => {
    if (!v.prizes.every((p, i) => i === 0 || p <= v.prizes[i - 1])) ctx.addIssue({ code: "custom", path: ["prizes"], message: "A lower place cannot win more than a higher one" });
  });

/** What applies when nothing is saved: off, with a small prize list ready to switch on. */
export function defaultPrizes(): PrizeSettings {
  return { enabled: false, prizes: [50, 30, 20], minWeeklyCoins: 50 };
}

const KEY = "weeklyPrizes";
const AUDITED = ["enabled", "prizes", "minWeeklyCoins"] as const;

export interface PrizeState {
  settings: PrizeSettings;
  defaults: PrizeSettings;
  source: "saved" | "default";
  version: number;
  updatedAt: Date | null;
}

/** The saved settings or the defaults. A stored document that fails the rules is ignored (prizes then stay off). */
export async function readPrizeState(): Promise<PrizeState> {
  const defaults = defaultPrizes();
  const row = await AppSetting.findById(KEY).lean();
  const parsed = row ? prizeSchema.safeParse(row.value) : null;
  if (row && parsed?.success) return { settings: parsed.data, defaults, source: "saved", version: row.version, updatedAt: row.updatedAt };
  return { settings: defaults, defaults, source: "default", version: row?.version ?? 0, updatedAt: row?.updatedAt ?? null };
}

/** Saves, or with `settings: null` resets to the defaults. Same version check and audit as the economy settings. */
export async function savePrizeSettings(args: { settings: PrizeSettings | null; expectedVersion: number; reason: string; audit: AuditContext }): Promise<{ ok: true; state: PrizeState } | { ok: false; reason: "conflict" }> {
  const ok = await inLedgerTransaction(async (session) => {
    const current = await AppSetting.findById(KEY, null, { session }).lean();
    if ((current?.version ?? 0) !== args.expectedVersion) return false;
    const savedNow = current ? prizeSchema.safeParse(current.value) : null;
    const before = pick((savedNow?.success ? savedNow.data : defaultPrizes()) as unknown as Record<string, unknown>, AUDITED);
    if (args.settings) {
      await AppSetting.updateOne(
        { _id: KEY },
        { $set: { value: args.settings, updatedBy: new Types.ObjectId(args.audit.actorId), updatedAt: new Date() }, $inc: { version: 1 } },
        { upsert: true, session },
      );
    } else {
      // Not deleted, so the version never goes back (see `saveEconomySettings`): an empty value means the defaults.
      await AppSetting.updateOne({ _id: KEY }, { $set: { value: {}, updatedBy: new Types.ObjectId(args.audit.actorId), updatedAt: new Date() }, $inc: { version: 1 } }, { upsert: true, session });
    }
    await recordAudit(
      args.audit,
      {
        action: args.settings ? "settings.weeklyPrizes.update" : "settings.weeklyPrizes.reset",
        targetType: "setting",
        targetId: KEY,
        before,
        after: pick((args.settings ?? defaultPrizes()) as unknown as Record<string, unknown>, AUDITED),
        reason: args.reason,
      },
      session,
    );
    return true;
  });
  if (!ok) return { ok: false, reason: "conflict" };
  return { ok: true, state: await readPrizeState() };
}

export type PrizeRunResult =
  | { status: "disabled" }
  | { status: "already_settled"; weekKey: string }
  | { status: "paid"; weekKey: string; awards: { userId: string; rank: number; coins: number }[]; totalCoins: number };

/**
 * Pays the prizes for the Dhaka week before the one `now` is in. Safe to run any number of times, also at once:
 * - the week's `weekly_prize_runs` document and every payment commit in one transaction, so a week is settled once;
 * - each payment also has the ledger key `weekly-prize:<week>:<user>`, which a replay cannot post twice.
 * Who is paid: the week's leaderboard (level 1 or above, active, no open or confirmed fraud flag, no coins from a
 * linked buyer), and also only a worker who is approved and has a confirmed email address when the prize is paid, and
 * who earned at least `minWeeklyCoins` that week. A worker who is skipped leaves the list, and the next worker takes
 * the open place, so the coins paid never exceed the configured list. Prizes are not task earnings, so they
 * are not counted against the daily earning cap, but they are ordinary coins afterwards (withdrawal limits apply).
 */
export async function awardWeeklyPrizes(now = new Date()): Promise<PrizeRunResult> {
  const { settings } = await readPrizeState();
  if (!settings.enabled) return { status: "disabled" };

  const weekEnd = dhakaWeekStart(now);
  const inWeek = new Date(weekEnd.getTime() - 1);
  const weekKey = dhakaWeekKey(inWeek);
  if (await WeeklyPrizeRun.exists({ _id: weekKey })) return { status: "already_settled", weekKey };

  const board = await computeWeeklyLeaderboard(inWeek);
  const candidates = board.entries.filter((e) => e.coins >= settings.minWeeklyCoins);
  const users = await User.find({ _id: { $in: candidates.map((c) => c.userId) } }).select("workerStatus emailVerifiedAt emailVerificationRequired email status role").lean();
  const byId = new Map(users.map((u) => [String(u._id), u]));
  const winners = candidates
    .filter((c) => {
      const u = byId.get(c.userId);
      return u && u.role === "worker" && u.status === "active" && u.workerStatus === "approved" && isEmailVerified(u);
    })
    .slice(0, settings.prizes.length)
    .map((c, i) => ({ ...c, rank: i + 1, prize: settings.prizes[i] }));

  try {
    return await inLedgerTransaction(async (session): Promise<PrizeRunResult> => {
      if (await WeeklyPrizeRun.exists({ _id: weekKey }).session(session)) return { status: "already_settled", weekKey };
      const totalCoins = winners.reduce((sum, w) => sum + w.prize, 0);
      await WeeklyPrizeRun.create(
        [
          {
            _id: weekKey,
            awards: winners.map((w) => ({ userId: new Types.ObjectId(w.userId), rank: w.rank, coins: w.prize, weekCoins: w.coins })),
            totalCoins,
            settings: { prizes: settings.prizes, minWeeklyCoins: settings.minWeeklyCoins },
          },
        ],
        { session },
      );
      for (const w of winners) {
        await postTransaction(
          {
            type: "weekly_prize",
            idempotencyKey: `weekly-prize:${weekKey}:${w.userId}`,
            entries: [
              { accountId: SYSTEM_ACCOUNTS.PROMOTIONS, amount: -w.prize },
              { accountId: userAccount(w.userId), amount: w.prize },
            ],
            meta: { userId: w.userId, note: `${weekKey} place ${w.rank}` },
            createdBy: "system",
          },
          session,
        );
        await queueNotification(
          {
            toUserId: w.userId,
            toEmail: byId.get(w.userId)!.email,
            message: `You finished number ${w.rank} on last week's leaderboard (${weekKey}) and won ${w.prize} coins.`,
            key: "weeklyPrize",
            params: { rank: w.rank, coins: w.prize, week: weekKey },
            actionRoute: "/leaderboard",
            type: "success",
            category: "promotions",
          },
          `weekly-prize:${weekKey}:${w.userId}`,
          session,
        );
      }
      await recordAudit(
        SYSTEM_AUDIT,
        {
          action: "leaderboard.prizes_paid",
          targetType: "leaderboard_week",
          targetId: weekKey,
          after: { winners: winners.map((w) => ({ userId: w.userId, rank: w.rank, coins: w.prize })), totalCoins },
        },
        session,
      );
      return { status: "paid", weekKey, awards: winners.map((w) => ({ userId: w.userId, rank: w.rank, coins: w.prize })), totalCoins };
    });
  } catch (err) {
    // Two runs at once: the other one committed the week first.
    if ((err as { code?: number }).code === 11000 && (await WeeklyPrizeRun.exists({ _id: weekKey }))) return { status: "already_settled", weekKey };
    throw err;
  }
}

