import { mkdirSync, writeFileSync } from "node:fs";
import { test as setup } from "@playwright/test";
import { approveWorker, AUTH_DIR, enrollMfa, grantCoins, login, makeAdmin, register, stateFile, type SharedAccounts } from "./helpers";

/**
 * The `setup` project: registers one shared account per role, signs each in through the real sign-in form (so the form
 * is still exercised every run) and saves the cookies with `storageState`. The admin also enrols two-factor, so the saved
 * session has passed the second step. Specs reuse them through `signedInAs` in helpers.ts. The files are
 * written to e2e/.auth/ (git-ignored) and replaced on every run, so no run depends on an earlier one.
 */
setup("save a signed-in session for each role", async ({ browser, request }) => {
  mkdirSync(AUTH_DIR, { recursive: true });
  const fresh = async () => {
    const ip = `10.${Math.floor(Math.random() * 256)}.${Math.floor(Math.random() * 256)}.${1 + Math.floor(Math.random() * 250)}`;
    const context = await browser.newContext({ extraHTTPHeaders: { "x-real-ip": ip } });
    return { context, page: await context.newPage() };
  };

  const worker = await register(request, "worker", "shared-worker");
  await approveWorker(worker.email);
  const buyer = await register(request, "buyer", "shared-buyer");
  // Read-mostly accounts: plenty of coins so a spec that posts a task from the shared buyer never runs dry.
  await grantCoins(buyer.email, 100_000);
  const admin = await makeAdmin(request);

  for (const user of [worker, buyer]) {
    const { context, page } = await fresh();
    await login(page, user);
    await context.storageState({ path: stateFile(user.role) });
    await context.close();
  }

  const { context, page } = await fresh();
  await login(page, admin);
  const { authenticator } = await enrollMfa(page.request);
  await page.waitForLoadState("networkidle");
  await context.storageState({ path: stateFile("admin") });
  await context.close();

  const accounts: SharedAccounts = { worker, buyer, admin: { ...admin, mfaSecret: authenticator.secret } };
  writeFileSync(`${AUTH_DIR}/accounts.json`, JSON.stringify(accounts, null, 2));
});
