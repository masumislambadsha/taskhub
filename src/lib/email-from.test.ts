import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const sent = vi.hoisted(() => [] as Array<Record<string, unknown>>);
vi.mock("resend", () => ({
  Resend: class {
    emails = { send: async (mail: Record<string, unknown>) => (sent.push(mail), { error: null }) };
  },
}));

import { emailFrom, sendRawEmail, supportEmailFrom } from "@/lib/email";
import { supportReplyEmail } from "@/lib/admin-support";

const NAMES = ["EMAIL_FROM", "SUPPORT_EMAIL_FROM"] as const;
const saved = Object.fromEntries(NAMES.map((n) => [n, process.env[n]]));

beforeEach(() => {
  sent.length = 0;
  for (const n of NAMES) delete process.env[n];
});
afterEach(() => {
  for (const n of NAMES) {
    if (saved[n] === undefined) delete process.env[n];
    else process.env[n] = saved[n];
  }
});

describe("emailFrom", () => {
  it("defaults to Resend's shared test sender", () => {
    expect(emailFrom()).toBe("TaskHub <onboarding@resend.dev>");
  });

  it("uses EMAIL_FROM when set, trimmed", () => {
    process.env.EMAIL_FROM = "  TaskHub <noreply@taskhub.example.com> ";
    expect(emailFrom()).toBe("TaskHub <noreply@taskhub.example.com>");
  });

  it("ignores a blank EMAIL_FROM", () => {
    process.env.EMAIL_FROM = "   ";
    expect(emailFrom()).toBe("TaskHub <onboarding@resend.dev>");
  });
});

describe("the sender of support replies", () => {
  const reply = () => supportReplyEmail("en", "person@example.test", "We fixed it.");
  const other = { to: "person@example.test", subject: "Something else", html: "<p>hi</p>" };

  it("is SUPPORT_EMAIL_FROM for a reply, and only for a reply", async () => {
    process.env.EMAIL_FROM = "TaskHub <noreply@taskhub.example.com>";
    process.env.SUPPORT_EMAIL_FROM = " TaskHub Support <support@taskhub.example.com> ";
    await sendRawEmail(reply(), "key-1");
    await sendRawEmail(other, "key-2");
    expect(sent.map((m) => m.from)).toEqual(["TaskHub Support <support@taskhub.example.com>", "TaskHub <noreply@taskhub.example.com>"]);
    expect(sent[0]).toMatchObject({ to: "person@example.test", subject: "We replied to your TaskHub support request" });
    // The label is ours; Resend must not get a field it does not know.
    expect(sent[0]).not.toHaveProperty("sender");
  });

  it("is the sender of every other email when it is not set, or blank", async () => {
    process.env.EMAIL_FROM = "TaskHub <noreply@taskhub.example.com>";
    expect(supportEmailFrom()).toBe("TaskHub <noreply@taskhub.example.com>");
    process.env.SUPPORT_EMAIL_FROM = "  ";
    await sendRawEmail(reply());
    expect(sent[0].from).toBe("TaskHub <noreply@taskhub.example.com>");
  });
});
