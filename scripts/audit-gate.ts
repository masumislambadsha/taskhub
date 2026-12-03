/**
 * `npm run audit:gate` (CI): runs `npm audit --omit=dev --json` in the root and in server/ and
 * applies security/audit-allowlist.json. Exit code 1 on any blocking advisory or allowlist problem.
 */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { evaluateAudit, type AllowEntry } from "../src/lib/audit-gate";

const allow: Record<string, AllowEntry[]> = JSON.parse(readFileSync("security/audit-allowlist.json", "utf8"));
let failed = false;

for (const dir of [".", "server"]) {
  let json = "{}";
  try {
    json = execFileSync("npm", ["audit", "--omit=dev", "--json"], { cwd: dir, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
  } catch (err) {
    // npm audit exits non-zero when it finds anything; the JSON is still on stdout.
    json = (err as { stdout?: string }).stdout || "{}";
  }
  const res = evaluateAudit(JSON.parse(json), allow[dir] ?? []);
  console.log(`\n[${dir}] ${res.ok ? "ok" : "FAILED"}`);
  for (const a of res.allowed) console.log(`  allowed  ${a.severity.padEnd(8)} ${a.package}: ${a.reason}`);
  for (const b of res.blocking) console.log(`  BLOCKING ${b.severity.padEnd(8)} ${b.package}`);
  for (const p of res.problems) console.log(`  PROBLEM  ${p}`);
  if (!res.ok) failed = true;
}
process.exit(failed ? 1 : 0);
