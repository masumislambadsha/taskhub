import { afterEach, describe, expect, it } from "vitest";
import { autoApproveAfterMs, DEFAULT_AUTO_APPROVE_AFTER_MS } from "./auto-approve";
import { DEFAULT_DISPUTE_WINDOW_MS, disputeWindowMs } from "./dispute-window";

const saved = { a: process.env.AUTO_APPROVE_AFTER_MS, d: process.env.DISPUTE_WINDOW_MS };
afterEach(() => {
  if (saved.a === undefined) delete process.env.AUTO_APPROVE_AFTER_MS;
  else process.env.AUTO_APPROVE_AFTER_MS = saved.a;
  if (saved.d === undefined) delete process.env.DISPUTE_WINDOW_MS;
  else process.env.DISPUTE_WINDOW_MS = saved.d;
});

describe("duration settings read from the environment", () => {
  // Found while load testing: .env.example has `AUTO_APPROVE_AFTER_MS=` (empty). Copying it as is gave 0 ms,
  // so every submission was approved by the worker process within a second of being made.
  it("treats an empty or blank AUTO_APPROVE_AFTER_MS as unset", () => {
    for (const raw of ["", "   "]) {
      process.env.AUTO_APPROVE_AFTER_MS = raw;
      expect(autoApproveAfterMs()).toBe(DEFAULT_AUTO_APPROVE_AFTER_MS);
    }
  });

  it("treats an empty DISPUTE_WINDOW_MS as unset, but still accepts an explicit 0", () => {
    process.env.DISPUTE_WINDOW_MS = "";
    expect(disputeWindowMs()).toBe(DEFAULT_DISPUTE_WINDOW_MS);
    process.env.DISPUTE_WINDOW_MS = "0";
    expect(disputeWindowMs()).toBe(0);
  });

  it("uses a number when one is given, and the default for junk", () => {
    process.env.AUTO_APPROVE_AFTER_MS = "5000";
    expect(autoApproveAfterMs()).toBe(5000);
    process.env.AUTO_APPROVE_AFTER_MS = "soon";
    expect(autoApproveAfterMs()).toBe(DEFAULT_AUTO_APPROVE_AFTER_MS);
    process.env.AUTO_APPROVE_AFTER_MS = "-1";
    expect(autoApproveAfterMs()).toBe(DEFAULT_AUTO_APPROVE_AFTER_MS);
  });
});
