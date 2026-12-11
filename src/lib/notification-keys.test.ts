// @vitest-environment node
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import en from "../../messages/en.json";
import bn from "../../messages/bn.json";
import { notificationText } from "./notification-text";

function files(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return files(p);
    return /\.ts$/.test(e.name) && !/\.test\./.test(e.name) ? [p] : [];
  });
}

describe("notification keys used by the producers", () => {
  // Only files that queue notifications: `key: "approved"`, `key: bySystem ? "approvedAuto" : "approved"` and `notice: { key: "..." }`.
  const text = files(__dirname).map((f) => fs.readFileSync(f, "utf8")).filter((t) => /queueNotification\(|notice:/.test(t)).join("\n");
  const keys = new Set<string>();
  // A key built in a template string (`disputeDecided_${who}_...`) is covered by the loop over every key in notification-text.test.ts.
  for (const m of text.matchAll(/\bkey:\s*([^,\n]+),/g)) if (!m[1].includes("`")) for (const q of m[1].matchAll(/"([a-z][A-Za-z]+)"/g)) keys.add(q[1]);
  const params = { task: "Logo", worker: "Rina", coins: 20, usd: 1, reason: "blurry", note: "n", reference: "r1", reply: "Done" };

  it("every key a producer writes has English and Bangla text, including worker verification and withdrawal notices", () => {
    for (const k of ["workerApproved", "workerRejected", "withdrawalRejected", "withdrawalExpired"]) expect(keys.has(k), `${k} is used by a producer`).toBe(true);
    for (const k of keys) {
      expect((en.notifications as Record<string, string>)[k], `en ${k}`).toBeTruthy();
      expect((bn.notifications as Record<string, string>)[k], `bn ${k}`).toBeTruthy();
    }
  });

  it("renders the verification and admin-notice texts in both languages, with the admin's reason as typed", () => {
    for (const k of ["workerApproved", "workerRejected", "withdrawalRejected", "withdrawalExpired"]) {
      for (const locale of ["en", "bn"] as const) {
        const out = notificationText(locale, k, params, "FALLBACK");
        expect(out, `${locale} ${k}`).not.toBe("FALLBACK");
        expect(out).not.toMatch(/\{|notifications\./);
      }
    }
    expect(notificationText("bn", "workerRejected", { reason: "ID photo cut off" }, "x")).toContain("ID photo cut off");
    expect(notificationText("bn", "withdrawalRejected", { reason: "Wrong account" }, "x")).toMatch(/[ঀ-৿]/);
    expect(notificationText("en", "withdrawalExpired", undefined, "x")).toContain("24 hours");
  });
});
