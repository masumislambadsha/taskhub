import { describe, expect, it } from "vitest";
import { evaluateAudit, type AllowEntry } from "./audit-gate";

const NOW = new Date("2026-12-03T00:00:00Z");
const reason = "A long enough reason that explains exactly why this is acceptable.";
const entry = (over: Partial<AllowEntry> = {}): AllowEntry => ({ package: "ws", reason, reviewBy: "2027-03-01", ...over });
const audit = (v: Record<string, "low" | "moderate" | "high" | "critical">) => ({ vulnerabilities: Object.fromEntries(Object.entries(v).map(([k, s]) => [k, { severity: s }])) });

describe("audit gate", () => {
  it("passes with no advisories, and ignores low and moderate ones", () => {
    expect(evaluateAudit({}, [], NOW).ok).toBe(true);
    expect(evaluateAudit(audit({ qs: "moderate", x: "low" }), [], NOW).ok).toBe(true);
  });

  it("blocks a high or critical advisory that is not allowed", () => {
    const res = evaluateAudit(audit({ lodash: "high", next: "critical" }), [], NOW);
    expect(res.ok).toBe(false);
    expect(res.blocking.map((b) => b.package).sort()).toEqual(["lodash", "next"]);
  });

  it("lets an allow-listed high advisory through, with its reason", () => {
    const res = evaluateAudit(audit({ ws: "high" }), [entry()], NOW);
    expect(res).toMatchObject({ ok: true, blocking: [], allowed: [{ package: "ws", reason }] });
  });

  it("never lets a critical advisory through, even if it is listed", () => {
    expect(evaluateAudit(audit({ ws: "critical" }), [entry()], NOW).ok).toBe(false);
  });

  it("fails when an allowlist entry has expired, and the advisory is blocking again", () => {
    const res = evaluateAudit(audit({ ws: "high" }), [entry({ reviewBy: "2026-12-02" })], NOW);
    expect(res.ok).toBe(false);
    expect(res.blocking).toHaveLength(1);
    expect(res.problems.join()).toMatch(/expired on 2026-12-02/);
  });

  it("fails on an entry that matches nothing, has a weak reason or a bad date", () => {
    expect(evaluateAudit({}, [entry()], NOW).problems.join()).toMatch(/matches no advisory/);
    expect(evaluateAudit(audit({ ws: "high" }), [entry({ reason: "ok" })], NOW).problems.join()).toMatch(/real reason/);
    expect(evaluateAudit(audit({ ws: "high" }), [entry({ reviewBy: "soon" })], NOW).problems.join()).toMatch(/valid reviewBy/);
  });

  it("an entry is still valid on its review date", () => {
    expect(evaluateAudit(audit({ ws: "high" }), [entry({ reviewBy: "2026-12-03" })], NOW).ok).toBe(true);
  });
});
