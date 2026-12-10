import client from "prom-client";
import { timingSafeEqual } from "node:crypto";

/**
 * Prometheus metrics for the web app. One registry per process, kept on
 * `globalThis` so Next's dev reloads do not register the same metric twice.
 */
const g = globalThis as unknown as { __taskhubMetrics?: ReturnType<typeof build> };

function build() {
  const registry = new client.Registry();
  registry.setDefaultLabels({ service: "web" });
  client.collectDefaultMetrics({ register: registry });

  const httpRequests = new client.Counter({
    name: "taskhub_http_requests_total",
    help: "HTTP requests handled by API routes",
    labelNames: ["route", "method", "status"] as const,
    registers: [registry],
  });
  const httpDuration = new client.Histogram({
    name: "taskhub_http_request_duration_seconds",
    help: "API route latency",
    labelNames: ["route", "method"] as const,
    buckets: [0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5],
    registers: [registry],
  });
  const ledgerTransactions = new client.Counter({
    name: "taskhub_ledger_transactions_total",
    help: "Ledger transactions posted inside a database transaction (replays excluded; a later rollback is not subtracted), by type",
    labelNames: ["type"] as const,
    registers: [registry],
  });
  const cspViolations = new client.Counter({
    name: "taskhub_csp_violations_total",
    help: "Content-Security-Policy violations reported by browsers (roadmap 4.6), by violated directive and disposition",
    labelNames: ["directive", "disposition"] as const,
    registers: [registry],
  });
  // AI spend (roadmap 2.7), set from the ai_usage collection each time Prometheus scrapes (see `refreshAiMetrics`),
  // so it covers calls made by the worker as well as the web app.
  const aiSpendToday = new client.Gauge({ name: "taskhub_ai_spend_usd_today", help: "Estimated AI spend today (UTC), in US dollars, by feature", labelNames: ["feature"] as const, registers: [registry] });
  const aiRequestsToday = new client.Gauge({ name: "taskhub_ai_requests_today", help: "AI calls logged today (UTC), by feature", labelNames: ["feature"] as const, registers: [registry] });
  const aiBudget = new client.Gauge({ name: "taskhub_ai_budget_usd", help: "The daily AI budget in US dollars (0 means AI is off)", registers: [registry] });
  // Nightly ledger reconciliation (roadmap 1.3), set from the latest stored run on each scrape.
  const reconcileMismatches = new client.Gauge({ name: "taskhub_ledger_reconcile_mismatches", help: "Mismatches found by the latest nightly ledger reconciliation (0 means it balanced)", registers: [registry] });
  const reconcileLastRun = new client.Gauge({ name: "taskhub_ledger_reconcile_last_run_timestamp_seconds", help: "When the latest nightly ledger reconciliation ran (0 means it has never run)", registers: [registry] });
  return { registry, httpRequests, httpDuration, ledgerTransactions, cspViolations, aiSpendToday, aiRequestsToday, aiBudget, reconcileMismatches, reconcileLastRun };
}

export function metrics() {
  return (g.__taskhubMetrics ??= build());
}

export function observeRequest(route: string, method: string, status: number, seconds: number) {
  const m = metrics();
  m.httpRequests.inc({ route, method, status: String(status) });
  m.httpDuration.observe({ route, method }, seconds);
}

export function countLedgerTransaction(type: string) {
  metrics().ledgerTransactions.inc({ type });
}

/** One CSP violation report; `directive` must already be one of the known names (see src/lib/csp-report.ts). */
export function countCspViolation(directive: string, disposition: string) {
  metrics().cspViolations.inc({ directive, disposition });
}

/** True when the Authorization header carries METRICS_TOKEN (constant-time compare). */
export function metricsAuthorized(header: string | null): boolean {
  const token = process.env.METRICS_TOKEN;
  if (!token || !header?.startsWith("Bearer ")) return false;
  const given = Buffer.from(header.slice(7));
  const want = Buffer.from(token);
  return given.length === want.length && timingSafeEqual(given, want);
}
