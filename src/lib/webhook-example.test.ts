// @vitest-environment node
import { describe, expect, it } from "vitest";
import { verifyTaskHubSignature } from "../../docs/examples/verify-signature.mjs";
import { signatureHeader } from "./webhooks";

/** The sample receiver in the docs must agree with what the server sends. */
describe("docs/examples/verify-signature.mjs", () => {
  it("accepts what the server signs and refuses a changed body, a wrong secret and an old timestamp", () => {
    const secret = "whsec_example";
    const body = JSON.stringify({ id: "1", type: "submission.approved", data: { a: 1 } });
    const header = signatureHeader(secret, body);
    expect(verifyTaskHubSignature(secret, header, body)).toBe(true);
    expect(verifyTaskHubSignature(secret, header, body + " ")).toBe(false);
    expect(verifyTaskHubSignature("whsec_other", header, body)).toBe(false);
    expect(verifyTaskHubSignature(secret, signatureHeader(secret, body, Date.now() - 6 * 60_000), body)).toBe(false);
    expect(verifyTaskHubSignature(secret, "garbage", body)).toBe(false);
  });
});
