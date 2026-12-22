// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import mongoose from "mongoose";
import Notification from "@/models/Notification";
import User from "@/models/User";
import { createUser, startTestDb } from "@/lib/payments/test-utils";
import en from "../../messages/en.json";
import { localeOfUser, notificationText } from "./notification-text";
import { defaultHandlers } from "./outbox";

vi.mock("@/lib/db", () => ({ connectDB: async () => mongoose }));
vi.mock("@/lib/realtime-emit", () => ({ emitToUser: vi.fn(async () => undefined) }));

let db: Awaited<ReturnType<typeof startTestDb>>;
beforeAll(async () => {
  db = await startTestDb("taskhub_notification_text_test");
}, 180_000);
afterAll(async () => {
  await db?.stop();
});
beforeEach(async () => {
  await db.reset();
  await Notification.deleteMany({});
});

const params = { task: "Logo", worker: "Rina", coins: 20, usd: 1, reason: "blurry", note: "n", reference: "r1", reply: "Done", message: "Still stuck", rank: 1, week: "2026-W48" };

describe("notificationText", () => {
  it("renders every notification key in both languages without falling back", () => {
    for (const key of Object.keys(en.notifications)) {
      for (const locale of ["en", "bn"] as const) {
        const text = notificationText(locale, key, params, "FALLBACK");
        expect(text, `${locale}.${key}`).not.toBe("FALLBACK");
        expect(text).not.toMatch(/\{|notifications\./);
      }
    }
    expect(notificationText("bn", "approved", params, "x")).toContain("অনুমোদিত");
  });
  it("uses the English fallback for a missing or unknown key or missing parameters", () => {
    expect(notificationText("bn", undefined, undefined, "English text")).toBe("English text");
    expect(notificationText("bn", "noSuchKey", params, "English text")).toBe("English text");
    expect(notificationText("bn", "approved", {}, "English text")).toBe("English text");
  });
});

describe("the notification handler", () => {
  it("writes the notification in the recipient's saved language, English by default", async () => {
    const bn = await createUser(0);
    const plain = await createUser(0);
    await User.updateOne({ _id: bn._id }, { $set: { locale: "bn" } });
    expect(await localeOfUser(String(bn._id))).toBe("bn");
    expect(await localeOfUser(String(plain._id))).toBe("en");
    const base = { toEmail: "x@e.test", message: 'Your submission for "Logo" was approved! +20 coins', key: "approved", params: { task: "Logo", coins: 20 } };
    await defaultHandlers.notification({ ...base, toUserId: String(bn._id) }, "k-bn");
    await defaultHandlers.notification({ ...base, toUserId: String(plain._id) }, "k-en");
    expect((await Notification.findOne({ outboxKey: "k-bn" }))?.message).toContain("অনুমোদিত");
    expect((await Notification.findOne({ outboxKey: "k-en" }))?.message).toBe(base.message);
  });
  it("a notification without a key keeps its own text", async () => {
    const u = await createUser(0);
    await defaultHandlers.notification({ toUserId: String(u._id), toEmail: "x@e.test", message: "Plain text" }, "k-plain");
    expect((await Notification.findOne({ outboxKey: "k-plain" }))?.message).toBe("Plain text");
  });
});
