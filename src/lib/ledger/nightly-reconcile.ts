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

/**
 * Runs the ledger reconciliation about once a day (called from the worker's sweep, which runs every 15 minutes).
 * The result is stored for the metrics and the alert. A mismatch is logged as an error and written to the audit
 * log; nothing is fixed automatically, because a mismatch means a person must look first.
 */
export async function runNightlyReconcile(
  deps: { now?: Date; reconcileFn?: () => Promise<ReconcileReport> } = {},
): Promise<{ status: "skipped" } | { status: "ran"; ok: boolean; mismatches: number }> {
  const now = deps.now ?? new Date();
  const last = await ReconcileRun.findOne().sort({ checkedAt: -1 }).lean();
  if (last && now.getTime() - last.checkedAt.getTime() < RECONCILE_EVERY_MS) return { status: "skipped" };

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
  return { status: "ran", ok, mismatches };
}

/** Sets the reconciliation gauges from the latest stored run. Zero mismatches when no run exists yet; the age gauge is 0 then too. */
export async function refreshReconcileMetrics(): Promise<void> {
  const last = await ReconcileRun.findOne().sort({ checkedAt: -1 }).lean();
  const m = metrics();
  m.reconcileMismatches.set(last?.mismatches ?? 0);
  m.reconcileLastRun.set(last ? Math.floor(last.checkedAt.getTime() / 1000) : 0);
}
