import { createHash } from "node:crypto";
import { dayStart, dhakaDateKey } from "@/lib/dhaka-day";
import AuditDigest from "@/models/AuditDigest";
import AuditLog from "@/models/AuditLog";

/**
 * A nightly fingerprint of the audit log, so that a later change shows. The app cannot change entries
 * itself (model hooks, database role); this is about someone who reaches the database another way.
 * It does not stop a person who can also rewrite `audit_digests`.
 */
const DAY_MS = 86_400_000;
/** An entry of a transaction that started before midnight can still commit a little after it. */
export const SEAL_AFTER_MS = 60 * 60 * 1000;
const DAYS_PER_RUN = 400;

/** The same text for the same entry, whatever order the database returns its fields in. */
function canonical(value: unknown): string {
  if (value instanceof Date) return JSON.stringify(value.toISOString());
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value && typeof value === "object") {
    const hex = (value as { toHexString?: () => string }).toHexString;
    if (hex) return JSON.stringify(hex.call(value));
    const keys = Object.keys(value).filter((k) => (value as Record<string, unknown>)[k] !== undefined).sort();
    return `{${keys.map((k) => `${JSON.stringify(k)}:${canonical((value as Record<string, unknown>)[k])}`).join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}

/** Reads the stored documents as they are, without the schema filling in or dropping fields. */
export async function digestOfDay(date: string): Promise<{ count: number; digest: string }> {
  const from = dayStart(date);
  const rows = AuditLog.collection.find({ createdAt: { $gte: from, $lt: new Date(from.getTime() + DAY_MS) } }, { sort: { createdAt: 1, _id: 1 } });
  const hash = createHash("sha256");
  let count = 0;
  for await (const row of rows) {
    hash.update(`${canonical(row)}\n`);
    count += 1;
  }
  return { count, digest: hash.digest("hex") };
}

const nextDate = (date: string) => dhakaDateKey(new Date(dayStart(date).getTime() + DAY_MS));

async function oldestEntryAt(): Promise<Date | null> {
  const row = await AuditLog.collection.findOne({}, { sort: { createdAt: 1 }, projection: { createdAt: 1 } });
  return row ? (row.createdAt as Date) : null;
}

/** Seals every day that has ended and has no fingerprint yet, quiet days included. */
export async function sealAuditDays(now = new Date(), outOfTime?: () => boolean): Promise<{ sealed: number }> {
  const last = await AuditDigest.findOne().sort({ date: -1 }).lean();
  const oldest = last ? null : await oldestEntryAt();
  if (!last && !oldest) return { sealed: 0 };
  let date = last ? nextDate(last.date) : dhakaDateKey(oldest!);
  let sealed = 0;
  while (sealed < DAYS_PER_RUN && !outOfTime?.() && dayStart(date).getTime() + DAY_MS + SEAL_AFTER_MS <= now.getTime()) {
    // Two runs may meet here: the first one to write the day wins.
    await AuditDigest.updateOne({ date }, { $setOnInsert: { ...(await digestOfDay(date)), createdAt: now } }, { upsert: true });
    sealed += 1;
    date = nextDate(date);
  }
  return { sealed };
}

export interface AuditVerification {
  /** How many sealed days were compared. */
  days: number;
  from: string | null;
  to: string | null;
  /** Days that no longer match, oldest first. `sealed` is null when the fingerprint itself is gone. */
  changed: Array<{ date: string; sealed: number | null; now: number }>;
  /** Entries dated before the first sealed day: there were none when it was sealed. */
  olderThanFirst: number;
}

export async function verifyAuditLog(): Promise<AuditVerification> {
  const sealed = await AuditDigest.find().sort({ date: 1 }).lean();
  if (!sealed.length) return { days: 0, from: null, to: null, changed: [], olderThanFirst: 0 };
  const byDate = new Map(sealed.map((d) => [d.date, d]));
  const from = sealed[0].date;
  const to = sealed[sealed.length - 1].date;
  const changed: AuditVerification["changed"] = [];
  for (let date = from; date <= to; date = nextDate(date)) {
    const kept = byDate.get(date);
    const current = await digestOfDay(date);
    if (!kept) changed.push({ date, sealed: null, now: current.count });
    else if (kept.digest !== current.digest) changed.push({ date, sealed: kept.count, now: current.count });
  }
  const olderThanFirst = await AuditLog.countDocuments({ createdAt: { $lt: dayStart(from) } });
  return { days: sealed.length, from, to, changed, olderThanFirst };
}
