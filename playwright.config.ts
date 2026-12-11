import { defineConfig } from "@playwright/test";

/** Run through `npm run test:e2e`, which starts the database, app and realtime server first. */
export default defineConfig({
  testDir: "./e2e",
  timeout: 300_000,
  expect: { timeout: 45_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3100",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    launchOptions: process.env.E2E_CHROMIUM ? { executablePath: process.env.E2E_CHROMIUM } : {},
  },
  // `setup` signs in once per role and saves the cookies (e2e/.auth); the specs use them through `signedInAs`.
  projects: [
    { name: "setup", testMatch: /auth\.setup\.ts/ },
    { name: "specs", testMatch: /.*\.spec\.ts/, dependencies: ["setup"] },
  ],
});
