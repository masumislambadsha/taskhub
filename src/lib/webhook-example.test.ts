// @vitest-environment node
import path from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";
import { signatureHeader } from "./webhooks";

/** The sample receiver in the docs must agree with what the server sends. */
describe("docs/examples/verify-signature.mjs", () => {
  it("accepts what the server signs and refuses a changed body, a wrong secret and an old timestamp", async () => {
    // Loaded by path, so the type-check in the Docker build (which has no docs folder) does not depend on it.
    const { verifyTaskHubSignature } = (await import(pathToFileURL(path.join(process.cwd(), "docs/examples/verify-signature.mjs")).href)) as { verifyTaskHubSignature: (secret: string, header: string, body: string) => boolean };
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
