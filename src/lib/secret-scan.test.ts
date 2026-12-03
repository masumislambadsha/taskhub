import { describe, expect, it } from "vitest";
import { scanText } from "./secret-scan";

// These are built from pieces so this file does not itself contain a real-looking secret.
const fake = {
  aws: "AKIA" + "ABCDEFGHIJKLMNOP",
  stripe: "sk_live_" + "a1b2c3d4e5f6g7h8i9j0",
  github: "ghp_" + "a".repeat(36),
  anthropic: "sk-ant-api03-" + "x".repeat(30),
  google: "AIza" + "B".repeat(35),
  key: "-----BEGIN " + "RSA PRIVATE KEY-----",
};

describe("secret scan", () => {
  it("finds the well-known formats, with file and line", () => {
    const text = ["const a = 1;", `aws=${fake.aws}`, `STRIPE=${fake.stripe}`, `t="${fake.github}"`, `k=${fake.anthropic}`, `g=${fake.google}`, fake.key].join("\n");
    const found = scanText("x.ts", text);
    expect(found.map((f) => f.rule)).toEqual(["AWS access key ID", "Stripe live secret key", "GitHub token", "Anthropic API key", "Google API key", "private key block"]);
    expect(found.map((f) => f.line)).toEqual([2, 3, 4, 5, 6, 7]);
    expect(found[0].file).toBe("x.ts");
  });

  it("finds a database URL with a real password, but not placeholders or local databases", () => {
    expect(scanText("e", "MONGODB_URI=mongodb+srv://app:Sup3rS3cretPw@cluster0.abcde.mongodb.net/db").map((f) => f.rule)).toEqual(["MongoDB URI with a password"]); // secret-scan: allow (a made-up URL used as the test input)
    for (const ok of [
      "MONGODB_URI=mongodb://localhost:27017/taskhub",
      "mongodb://user:password@host/db",
      "mongodb://user:${MONGO_PASSWORD}@host/db",
      "mongodb://root:examplepass@mongo:27017/taskhub",
      "mongodb://127.0.0.1:27017/x",
    ]) expect(scanText("e", ok), ok).toEqual([]);
  });

  it("ignores test keys, normal code and a line marked as a known fake", () => {
    expect(scanText("e", "STRIPE_SECRET_KEY=sk_test_abcdefghijklmnop1234")).toEqual([]);
    expect(scanText("e", "const token = crypto.randomBytes(32).toString('hex'); // AKIA is a prefix")).toEqual([]);
    expect(scanText("e", `fixture = "${fake.aws}" // secret-scan: allow (documented fake)`)).toEqual([]);
  });
});
