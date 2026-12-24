import { logger } from "@/lib/logger";
import { recordAudit, SYSTEM_AUDIT } from "@/lib/audit";
import { metrics } from "@/lib/metrics";
import ReconcileRun from "@/models/ReconcileRun";
import { reconcile, type ReconcileReport } from "./reconcile";

const log = logger.child({ module: "nightly-reconcile" });
const DAY_MS = 24 * 60 * 60 * 1000;
/** A bit under a day, so a sweep that runs a little early tomorrow still counts as "due". */
export const RECONCILE_EVERY_MS = DAY_MS - 60 * 60 * 1000;

export function countMismatches(r: ReconcileReport): number {
  return r.balanceMismatches.length + r.escrowMismatches.length + r.negativeBalances.length + (r.payoutsMismatch ? 1 : 0) + (r.globalJournalSum !== 0 || r.globalCachedSum !== 0 ? 1 : 0);
}

function sampleOf(r: ReconcileReport): string[] {
  return [...r.balanceMismatches.map((m) => m.accountId), ...r.escrowMismatches.map((m) => m.accountId), ...r.negativeBalances.map((m) => m.accountId)].slice(0, 10);
}

interface Deps {
  now?: Date;
  reconcileFn?: () => Promise<ReconcileReport>;
}

/** The last stored check, or null when there was none yet. */
export function lastReconcile() {
  return ReconcileRun.findOne().sort({ checkedAt: -1 }).lean();
}

/**
 * Runs the ledger reconciliation about once a day (called from the worker's sweep, which runs every 15 minutes).
 */
export async function runNightlyReconcile(deps: Deps = {}): Promise<{ status: "skipped" } | { status: "ran"; ok: boolean; mismatches: number }> {
  const now = deps.now ?? new Date();
  const last = await lastReconcile();
  if (last && now.getTime() - last.checkedAt.getTime() < RECONCILE_EVERY_MS) return { status: "skipped" };
  return { status: "ran", ...(await checkBooks({ ...deps, now })) };
}

/**
 * Checks the books now: the daily check, and the "Check now" button of the admin ledger page. The result is stored for
 * that page, the admin dashboard, the metrics and the alert. A mismatch is logged as an error and written to the audit
 * log; nothing is fixed automatically, because a mismatch means a person must look first.
 */
export async function checkBooks(deps: Deps = {}): Promise<{ ok: boolean; mismatches: number }> {
  const now = deps.now ?? new Date();
  const started = Date.now();
  const report = await (deps.reconcileFn ?? reconcile)();
  const mismatches = countMismatches(report);
  const ok = report.ok && mismatches === 0;
  await ReconcileRun.create({ checkedAt: now, ok, mismatches, counts: report.counts, sample: sampleOf(report), ms: Date.now() - started });
  if (ok) {
    log.info({ counts: report.counts }, "ledger reconciliation ok");
  } else {
    log.error({ mismatches, sample: sampleOf(report) }, "LEDGER RECONCILIATION MISMATCH");
    await recordAudit(SYSTEM_AUDIT, { action: "ledger.reconcile_mismatch", targetType: "ledger", targetId: "nightly", after: { mismatches, sample: sampleOf(report) } });
  }
  return { ok, mismatches };
}

/** Without a stored check for two days, the daily check itself is what needs a look. */
const STALE_AFTER_MS = 2 * DAY_MS;

/** What the admin dashboard warns about; null when the last check was recent and found nothing. A new platform had no check yet, and that is fine too. */
export async function booksWarning(now = new Date()): Promise<{ kind: "mismatch" | "stale"; mismatches: number; checkedAt: Date } | null> {
  const last = await lastReconcile();
  if (!last) return null;
  const { mismatches, checkedAt } = last;
  if (!last.ok) return { kind: "mismatch", mismatches, checkedAt };
  return now.getTime() - checkedAt.getTime() > STALE_AFTER_MS ? { kind: "stale", mismatches, checkedAt } : null;
}

/** Sets the reconciliation gauges from the latest stored run. Zero mismatches when no run exists yet; the age gauge is 0 then too. */
export async function refreshReconcileMetrics(): Promise<void> {
  const last = await lastReconcile();
  const m = metrics();
  m.reconcileMismatches.set(last?.mismatches ?? 0);
  m.reconcileLastRun.set(last ? Math.floor(last.checkedAt.getTime() / 1000) : 0);
}
