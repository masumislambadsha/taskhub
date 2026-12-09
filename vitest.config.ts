import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
    // Admin two-factor is off for the general tests; mfa.test.ts turns it on for itself.
    env: { LOG_LEVEL: "silent", MFA_ENFORCED: "false", MFA_BCRYPT_COST: "4", DISPUTE_WINDOW_MS: "0" },
    // One in-memory MongoDB replica set is shared by all test files.
    globalSetup: ["src/lib/payments/global-setup.ts"],
    hookTimeout: 180_000,
    // Most of the suite talks to the shared in-memory MongoDB replica set, and on a busy machine (a CI runner, or other
    // work running at the same time) a transaction can take longer than the 5 s default. A real hang still fails here.
    testTimeout: 30_000,
  },
});
