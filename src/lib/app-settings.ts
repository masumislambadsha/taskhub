import mongoose from "mongoose";
import { z } from "zod";
import AppSetting from "@/models/AppSetting";
import { MIN_WITHDRAWAL_COINS, WITHDRAWAL_DAILY_LIMIT_COINS, WITHDRAWAL_WEEKLY_LIMIT_COINS } from "@/lib/constants";
import { DAILY_EARNING_CAP, LEVELS, WITHDRAWAL_LIMIT_MULTIPLIER } from "@/lib/trust";
import { pick, recordAudit, type AuditContext } from "@/lib/audit";
import { inLedgerTransaction } from "@/lib/ledger/run";

/**
 * The numbers an admin may change without a deploy: daily earning caps and withdrawal limits by trust level, and
 * the score that starts each level. One document in `app_settings` (`_id: "economy"`). A saved value wins; with
 * nothing saved the code defaults apply, and `EARNING_CAPS` (env) still overrides only the earning caps.
 */
export interface EconomySettings {
  /** Coins a worker of level 0 to 3 may earn (or have waiting for review) per Dhaka day. */
  dailyEarningCaps: [number, number, number, number];
  /** Base daily and weekly withdrawal limits in coins, before the level multiplier. */
  withdrawalDailyLimit: number;
  withdrawalWeeklyLimit: number;
  /** Multiplies both withdrawal limits, by level 0 to 3. */
  withdrawalMultipliers: [number, number, number, number];
  /** The trust score where level 1, 2 and 3 start (level 0 starts at 0). Applied when a score is next computed. */
  levelMins: [number, number, number];
}

const coins = z.number().int().min(1).max(1_000_000);
const multiplier = z.number().min(0.1).max(20);
const score = z.number().int().min(1).max(100);
const rising = (a: readonly number[], strict: boolean) => a.every((v, i) => i === 0 || (strict ? v > a[i - 1] : v >= a[i - 1]));

/** What an admin may save. Unknown fields are refused. */
export const economySchema = z
  .strictObject({
    dailyEarningCaps: z.tuple([coins, coins, coins, coins]),
    withdrawalDailyLimit: z.number().int().min(MIN_WITHDRAWAL_COINS).max(10_000_000),
    withdrawalWeeklyLimit: z.number().int().min(MIN_WITHDRAWAL_COINS).max(50_000_000),
    withdrawalMultipliers: z.tuple([multiplier, multiplier, multiplier, multiplier]),
    levelMins: z.tuple([score, score, score]),
  })
  .superRefine((v, ctx) => {
    const bad = (path: string, message: string) => ctx.addIssue({ code: "custom", path: [path], message });
    if (!rising(v.dailyEarningCaps, false)) bad("dailyEarningCaps", "A higher level cannot have a lower daily cap");
    if (!rising(v.withdrawalMultipliers, false)) bad("withdrawalMultipliers", "A higher level cannot have a lower multiplier");
    if (!rising(v.levelMins, true)) bad("levelMins", "Each level must start at a higher score than the one before");
    if (v.withdrawalWeeklyLimit < v.withdrawalDailyLimit) bad("withdrawalWeeklyLimit", "The weekly limit cannot be lower than the daily limit");
    if (Math.floor(v.withdrawalDailyLimit * v.withdrawalMultipliers[0]) < MIN_WITHDRAWAL_COINS) {
      bad("withdrawalMultipliers", `Level 0 must still be able to withdraw the minimum of ${MIN_WITHDRAWAL_COINS} coins in a day`);
    }
  });

/** The settings when nothing is saved: the code values, with `EARNING_CAPS` (env) for the earning caps. */
export function defaultEconomy(): EconomySettings {
  const fromEnv = (process.env.EARNING_CAPS ?? "").split(",").map((n) => Number(n.trim()));
  const caps = fromEnv.length === 4 && fromEnv.every((n) => Number.isFinite(n) && n > 0) ? fromEnv : [0, 1, 2, 3].map((l) => DAILY_EARNING_CAP[l as 0 | 1 | 2 | 3]);
  return {
    dailyEarningCaps: caps as EconomySettings["dailyEarningCaps"],
    withdrawalDailyLimit: WITHDRAWAL_DAILY_LIMIT_COINS,
    withdrawalWeeklyLimit: WITHDRAWAL_WEEKLY_LIMIT_COINS,
    withdrawalMultipliers: [0, 1, 2, 3].map((l) => WITHDRAWAL_LIMIT_MULTIPLIER[l as 0 | 1 | 2 | 3]) as EconomySettings["withdrawalMultipliers"],
    levelMins: LEVELS.slice(1).map((l) => l.min) as EconomySettings["levelMins"],
  };
}

const KEY = "economy";
/** Another web process picks up a save within this time. The process that saved sees it at once. */
export const SETTINGS_CACHE_MS = 10_000;
let cache: { at: number; value: EconomySettings } | null = null;
export function resetSettingsCache() {
  cache = null;
}

export interface EconomyState {
  settings: EconomySettings;
  defaults: EconomySettings;
  source: "saved" | "default";
  version: number;
  updatedAt: Date | null;
  updatedBy: string | null;
}

/** The saved settings, or the defaults. A stored document that no longer passes the rules is ignored (the defaults apply). */
export async function readEconomyState(): Promise<EconomyState> {
  const defaults = defaultEconomy();
  const row = await AppSetting.findById(KEY).lean();
  const parsed = row ? economySchema.safeParse(row.value) : null;
  if (row && parsed?.success) {
    return { settings: parsed.data as EconomySettings, defaults, source: "saved", version: row.version, updatedAt: row.updatedAt, updatedBy: String(row.updatedBy) };
  }
  return { settings: defaults, defaults, source: "default", version: row?.version ?? 0, updatedAt: row?.updatedAt ?? null, updatedBy: row ? String(row.updatedBy) : null };
}

/** The settings in force, cached for `SETTINGS_CACHE_MS`. Call after `connectDB()`. */
export async function getEconomySettings(now = Date.now()): Promise<EconomySettings> {
  if (cache && now - cache.at < SETTINGS_CACHE_MS) return cache.value;
  const { settings } = await readEconomyState();
  cache = { at: now, value: settings };
  return settings;
}

export type SaveResult = { ok: true; state: EconomyState } | { ok: false; reason: "conflict" };

const AUDITED = ["dailyEarningCaps", "withdrawalDailyLimit", "withdrawalWeeklyLimit", "withdrawalMultipliers", "levelMins"] as const;

/**
 * Saves (or, with `settings: null`, resets to the defaults by emptying the document, which keeps counting versions). `expectedVersion` is the
 * version the admin was looking at (0 when nothing was saved); a different one means someone else saved first.
 * The change and its audit entry commit together.
 */
export async function saveEconomySettings(args: {
  settings: EconomySettings | null;
  expectedVersion: number;
  reason: string;
  audit: AuditContext;
}): Promise<SaveResult> {
  const result = await inLedgerTransaction(async (session): Promise<SaveResult | { ok: true; done: true }> => {
    const current = await AppSetting.findById(KEY, null, { session }).lean();
    const currentVersion = current?.version ?? 0;
    if (currentVersion !== args.expectedVersion) return { ok: false, reason: "conflict" };
    const savedNow = current ? economySchema.safeParse(current.value) : null;
    const before = pick((savedNow?.success ? savedNow.data : defaultEconomy()) as unknown as Record<string, unknown>, AUDITED);
    const actor = new mongoose.Types.ObjectId(args.audit.actorId);
    if (args.settings) {
      await AppSetting.updateOne(
        { _id: KEY },
        { $set: { value: args.settings, updatedBy: actor, updatedAt: new Date() }, $inc: { version: 1 } },
        { upsert: true, session },
      );
    } else {
      // Not deleted: the version must never go back, or a form opened before the reset could be saved over what was
      // saved after it. An empty value does not pass the rules, so the defaults apply (see `readEconomyState`).
      await AppSetting.updateOne({ _id: KEY }, { $set: { value: {}, updatedBy: actor, updatedAt: new Date() }, $inc: { version: 1 } }, { upsert: true, session });
    }
    await recordAudit(
      args.audit,
      {
        action: args.settings ? "settings.economy.update" : "settings.economy.reset",
        targetType: "setting",
        targetId: KEY,
        before,
        after: args.settings ? pick(args.settings as unknown as Record<string, unknown>, AUDITED) : pick(defaultEconomy() as unknown as Record<string, unknown>, AUDITED),
        reason: args.reason,
      },
      session,
    );
    return { ok: true, done: true };
  });
  if (!result.ok) return result;
  resetSettingsCache();
  return { ok: true, state: await readEconomyState() };
}
