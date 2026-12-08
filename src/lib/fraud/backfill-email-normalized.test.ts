// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import User from "@/models/User";
import { startTestDb } from "@/lib/payments/test-utils";
import { normalizeEmail } from "./signals";
import { backfillEmailNormalized } from "./backfill-email-normalized";

let db: Awaited<ReturnType<typeof startTestDb>>;
beforeAll(async () => {
  db = await startTestDb("taskhub_backfill_email_test");
}, 180_000);
afterAll(async () => {
  await db?.stop();
});
beforeEach(async () => {
  await db.reset();
});

// Old accounts have no emailNormalized; insert through the driver so Mongoose adds nothing.
const old = (email: string) => User.collection.insertOne({ name: email, email, role: "worker", status: "active" });
const normalizedOf = async (email: string) => (await User.collection.findOne({ email }))?.emailNormalized as string | undefined;

describe("backfillEmailNormalized", () => {
  it("sets the field with the same normalization as sign-up, in several batches", async () => {
    for (let i = 0; i < 7; i++) await old(`Person.${i}+tag@Gmail.com`);
    await old("plain@example.com");
    const res = await backfillEmailNormalized({ batchSize: 3 });
    expect(res).toMatchObject({ scanned: 8, updated: 8, collisions: [] });
    expect(await normalizedOf("Person.4+tag@Gmail.com")).toBe(normalizeEmail("Person.4+tag@Gmail.com"));
    expect(await normalizedOf("Person.4+tag@Gmail.com")).toBe("person4@gmail.com");
    expect(await User.countDocuments({ emailNormalized: { $exists: false } })).toBe(0);
  });

  it("dry run writes nothing", async () => {
    await old("a.b@gmail.com");
    const res = await backfillEmailNormalized({ dryRun: true });
    expect(res).toMatchObject({ scanned: 1, updated: 1 });
    expect(await normalizedOf("a.b@gmail.com")).toBeUndefined();
  });

  it("is idempotent and leaves accounts that already have the field alone", async () => {
    await old("x@example.com");
    await User.collection.insertOne({ name: "set", email: "Set@Example.com", emailNormalized: "custom@example.com", role: "worker" });
    expect((await backfillEmailNormalized({})).updated).toBe(1);
    const second = await backfillEmailNormalized({});
    expect(second).toMatchObject({ scanned: 0, updated: 0 });
    expect(await normalizedOf("Set@Example.com")).toBe("custom@example.com");
  });

  it("reports two old accounts for one inbox instead of failing, and updates the rest", async () => {
    await old("dup.one@gmail.com");
    await old("dupone+x@gmail.com");
    await old("other@example.com");
    const res = await backfillEmailNormalized({ batchSize: 1 });
    expect(res.updated).toBe(2);
    expect(res.collisions).toHaveLength(1);
    expect(res.collisions[0].emailNormalized).toBe("dupone@gmail.com");
    expect(await User.countDocuments({ emailNormalized: { $exists: false } })).toBe(1);
  });

  it("dry run also reports a collision with an account that already has the field", async () => {
    await User.collection.insertOne({ name: "n", email: "a@gmail.com", emailNormalized: "a@gmail.com", role: "worker" });
    await old("a+old@gmail.com");
    const res = await backfillEmailNormalized({ dryRun: true });
    expect(res).toMatchObject({ scanned: 1, updated: 0 });
    expect(res.collisions).toHaveLength(1);
  });
});
