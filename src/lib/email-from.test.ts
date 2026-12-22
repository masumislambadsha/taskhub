import { afterEach, describe, expect, it } from "vitest";
import { emailFrom } from "@/lib/email";

describe("emailFrom", () => {
  const saved = process.env.EMAIL_FROM;
  afterEach(() => {
    if (saved === undefined) delete process.env.EMAIL_FROM;
    else process.env.EMAIL_FROM = saved;
  });

  it("defaults to Resend's shared test sender", () => {
    delete process.env.EMAIL_FROM;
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
