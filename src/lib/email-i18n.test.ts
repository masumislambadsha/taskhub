// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import mongoose from "mongoose";
import { NextRequest } from "next/server";
import User from "@/models/User";
import { createUser, startTestDb } from "@/lib/payments/test-utils";
import { resetMemoryLimits } from "@/lib/ratelimit";

const sent = vi.hoisted(() => [] as { to: string; subject: string; html: string }[]);
vi.mock("resend", () => ({
  Resend: class {
    emails = { send: async (m: { to: string; subject: string; html: string }) => (sent.push(m), { error: null }) };
  },
}));
vi.mock("@/lib/db", () => ({ connectDB: async () => mongoose }));

import { POST as forgotPost } from "@/app/api/v1/auth/forgot-password/route";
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

describe("a password-reset email is in the language of the page that asked for it", () => {
  const BANGLA = "আপনার টাস্কহাব পাসওয়ার্ড রিসেট করুন";
  const ENGLISH = "Reset your TaskHub password";
  beforeEach(resetMemoryLimits);

  /** The subject of the email to an account with this saved language, asked for by a browser with these headers. */
  async function subjectFor(saved: "en" | "bn" | undefined, headers: Record<string, string>) {
    const { _id, email } = await createUser(0);
    if (saved) await User.updateOne({ _id }, { $set: { locale: saved } });
    const res = await forgotPost(new NextRequest("https://app.test/api", { method: "POST", headers, body: JSON.stringify({ email }) }));
    expect(res.status).toBe(200);
    const mails = sent.filter((m) => m.to === email);
    expect(mails).toHaveLength(1);
    return mails[0].subject;
  }

  it("for an account with no saved language", async () => {
    expect(await subjectFor(undefined, { cookie: "NEXT_LOCALE=bn", "accept-language": "en" })).toBe(BANGLA);
    expect(await subjectFor(undefined, { "accept-language": "bn-BD,bn;q=0.9,en;q=0.8" })).toBe(BANGLA);
    expect(await subjectFor(undefined, {})).toBe(ENGLISH);
  });

  it("the language chosen on the page comes before the saved one, and the saved one before the browser's", async () => {
    expect(await subjectFor("en", { cookie: "NEXT_LOCALE=bn", "accept-language": "en" })).toBe(BANGLA);
    expect(await subjectFor("bn", { cookie: "NEXT_LOCALE=en", "accept-language": "bn" })).toBe(ENGLISH);
    expect(await subjectFor("bn", { "accept-language": "en" })).toBe(BANGLA);
    expect(await subjectFor("en", { cookie: "NEXT_LOCALE=xx", "accept-language": "bn" })).toBe(ENGLISH);
  });
});
