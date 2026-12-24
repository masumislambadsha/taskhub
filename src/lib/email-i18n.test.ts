// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import mongoose from "mongoose";
import User from "@/models/User";
import { createUser, startTestDb } from "@/lib/payments/test-utils";

const sent = vi.hoisted(() => [] as { to: string; subject: string; html: string }[]);
vi.mock("resend", () => ({
  Resend: class {
    emails = { send: async (m: { to: string; subject: string; html: string }) => (sent.push(m), { error: null }) };
  },
}));
vi.mock("@/lib/db", () => ({ connectDB: async () => mongoose }));

import { sendPasswordResetEmail, sendWithdrawalConfirmationEmail } from "./email";

let db: Awaited<ReturnType<typeof startTestDb>>;
beforeAll(async () => {
  db = await startTestDb("taskhub_email_i18n_test");
}, 180_000);
afterAll(async () => {
  await db?.stop();
});
beforeEach(async () => {
  await db.reset();
  sent.length = 0;
});

describe("emails follow the account's language", () => {
  it("password reset and withdrawal confirmation are Bangla for a Bangla account and English otherwise", async () => {
    const bn = await createUser(0);
    const en = await createUser(0);
    await User.updateOne({ _id: bn._id }, { $set: { locale: "bn" } });
    const emailOf = async (id: unknown) => (await User.findById(id).select("email").lean())!.email;
    const [bnMail, enMail] = [await emailOf(bn._id), await emailOf(en._id)];

    await sendPasswordResetEmail(bnMail, "https://x.test/reset?token=t");
    await sendPasswordResetEmail(enMail, "https://x.test/reset?token=t");
    expect(sent[0].subject).toBe("আপনার টাস্কহাব পাসওয়ার্ড রিসেট করুন");
    expect(sent[0].html).toContain("পাসওয়ার্ড রিসেট করুন");
    expect(sent[0].html).toContain("https://x.test/reset?token=t");
    expect(sent[1].subject).toBe("Reset your TaskHub password");
    expect(sent[1].html).toContain("Reset Password");

    await sendWithdrawalConfirmationEmail(bnMail, "https://x.test/confirm?t=1", { coins: 200, paymentSystem: "bkash" });
    await sendWithdrawalConfirmationEmail(enMail, "https://x.test/confirm?t=1", { coins: 200, paymentSystem: "bkash" });
    expect(sent[2].subject).toBe("আপনার টাস্কহাব উত্তোলন নিশ্চিত করুন");
    expect(sent[2].html).toContain("<b>200 কয়েন</b>");
    expect(sent[2].html).toContain("বিকাশ");
    expect(sent[2].html).toContain("https://x.test/confirm?t=1");
    expect(sent[3].html).toContain("<b>200 coins</b> to bKash");
    // No message key leaks into any email.
    for (const m of sent) expect(m.html + m.subject).not.toMatch(/emails\.|reset\.|withdrawal\.(title|body)/);
  });

  it("an address with no account gets English", async () => {
    await sendPasswordResetEmail("nobody@e.test", "https://x.test/r");
    expect(sent[0].subject).toBe("Reset your TaskHub password");
  });
});
