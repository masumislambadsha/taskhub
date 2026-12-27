// @vitest-environment node
import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";
import mongoose from "mongoose";
import { createApiKey } from "@/lib/api-keys";
import { DEMO_ACCOUNTS } from "@/lib/demo-accounts";
import { createUser, startTestDb } from "@/lib/payments/test-utils";
import ApiKey from "@/models/ApiKey";
import User from "@/models/User";
import WebhookEndpoint from "@/models/WebhookEndpoint";
import { clearDemoKeys } from "./demo-keys";

let db: Awaited<ReturnType<typeof startTestDb>>;
beforeAll(async () => {
  db = await startTestDb("taskhub_demo_keys_test");
}, 180_000);
afterAll(async () => {
  await db?.stop();
});
beforeEach(async () => {
  await db.reset();
  await Promise.all([ApiKey.deleteMany({}), WebhookEndpoint.deleteMany({})]);
});

/** A key and a webhook of this age. */
async function leave(userId: mongoose.Types.ObjectId, name: string, hours: number) {
  const createdAt = new Date(Date.now() - hours * 3_600_000);
  const key = await createApiKey(String(userId), name, ["tasks:read"]);
  if (!key.ok) throw new Error("key failed");
  await ApiKey.collection.updateOne({ _id: new mongoose.Types.ObjectId(key.id) }, { $set: { createdAt } });
  await WebhookEndpoint.create({ userId, url: `https://${name}.example.com/`, secret: { iv: "a", tag: "b", data: "c" }, events: ["submission.created"], createdAt });
}

it("deletes what is older than a day from the shared demo accounts, and nothing of anybody else", async () => {
  const demo = await User.create({ name: "Buyer", email: DEMO_ACCOUNTS.find((a) => a.role === "buyer")!.email, role: "buyer" });
  const buyer = await createUser(0);
  await leave(demo._id, "demo-old", 25);
  await leave(demo._id, "demo-new", 23);
  await leave(buyer._id, "own-old", 24 * 90);

  expect(await clearDemoKeys()).toEqual({ keys: 1, webhooks: 1 });
  expect((await ApiKey.distinct("name")).sort()).toEqual(["demo-new", "own-old"]);
  expect((await WebhookEndpoint.distinct("url")).sort()).toEqual(["https://demo-new.example.com/", "https://own-old.example.com/"]);
  expect(await clearDemoKeys()).toEqual({ keys: 0, webhooks: 0 });
});

it("does nothing where there are no demo accounts", async () => {
  const buyer = await createUser(0);
  await leave(buyer._id, "own", 48);
  expect(await clearDemoKeys()).toEqual({ keys: 0, webhooks: 0 });
  expect(await ApiKey.countDocuments()).toBe(1);
});
