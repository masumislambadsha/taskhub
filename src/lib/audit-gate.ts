/**
 * The dependency audit gate for CI. `npm audit` alone is all-or-nothing: one advisory with no fix
 * would block every merge, so people turn it off. This fails on any high or critical advisory
 * unless it is in security/audit-allowlist.json with a reason and a review date, and it also
 * fails when an allowlist entry has expired (so exceptions get looked at again) or no longer
 * matches anything (so the list does not collect dead entries).
 */
export interface AllowEntry {
  package: string;
  reason: string;
  /** YYYY-MM-DD. After this date the entry stops working and the gate fails until it is reviewed. */
  reviewBy: string;
}

type Severity = "info" | "low" | "moderate" | "high" | "critical";
interface AuditJson {
  vulnerabilities?: Record<string, { severity: Severity; isDirect?: boolean }>;
}

export interface GateResult {
  ok: boolean;
  blocking: Array<{ package: string; severity: Severity }>;
  allowed: Array<{ package: string; severity: Severity; reason: string }>;
  problems: string[];
}

export function evaluateAudit(audit: AuditJson, allow: AllowEntry[], now = new Date()): GateResult {
  const problems: string[] = [];
  const high = Object.entries(audit.vulnerabilities ?? {}).filter(([, v]) => v.severity === "high" || v.severity === "critical");
  const byName = new Map(allow.map((a) => [a.package, a]));
  const blocking: GateResult["blocking"] = [];
  const allowed: GateResult["allowed"] = [];
  const used = new Set<string>();

  for (const [name, v] of high) {
    const entry = byName.get(name);
    if (entry && v.severity === "critical") {
      // Never allow-listed: a critical advisory must be fixed.
      blocking.push({ package: name, severity: v.severity });
    } else if (entry && new Date(`${entry.reviewBy}T23:59:59Z`).getTime() >= now.getTime()) {
      used.add(name);
      allowed.push({ package: name, severity: v.severity, reason: entry.reason });
    } else {
      blocking.push({ package: name, severity: v.severity });
    }
  }
  for (const entry of allow) {
    if (!entry.reason || entry.reason.trim().length < 20) problems.push(`allowlist entry "${entry.package}" needs a real reason`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(entry.reviewBy)) problems.push(`allowlist entry "${entry.package}" has no valid reviewBy date`);
    else if (new Date(`${entry.reviewBy}T23:59:59Z`).getTime() < now.getTime()) problems.push(`allowlist entry "${entry.package}" expired on ${entry.reviewBy}: review it`);
    if (!used.has(entry.package) && !high.some(([n]) => n === entry.package)) problems.push(`allowlist entry "${entry.package}" matches no advisory any more: remove it`);
  }
  return { ok: blocking.length === 0 && problems.length === 0, blocking, allowed, problems };
}
