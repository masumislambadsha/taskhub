import { expect, test, type Page } from "@playwright/test";
import { Authenticator, db, makeAdmin, signedIn } from "./helpers";

/**
 * Admin two-factor, with the production default (it is ON in the e2e stack). A password alone gets an admin
 * nowhere: first sign-in must enrol an authenticator, and every later sign-in must present a code.
 */
/**
 * Opening an admin page without two-factor makes the app redirect to /admin/security, which cancels the
 * original navigation (net::ERR_ABORTED). That is the behaviour under test, so only that error is ignored
 * here; the assertion on the final URL that follows is the real check, and any other error still fails.
 */
async function openAdmin(page: Page, path: string): Promise<void> {
  await page.goto(path, { waitUntil: "commit" }).catch((err) => {
    if (!String(err).includes("ERR_ABORTED")) throw err;
  });
}

test("an admin must set up two-factor, then enter a valid code at every sign-in", async ({ browser, request }) => {
  const admin = await makeAdmin(request);

  // First sign-in: the password works, but the admin area stays closed until two-factor exists.
  const first = await signedIn(browser, admin);
  await openAdmin(first.page, "/admin/dashboard");
  await expect(first.page).toHaveURL(/\/admin\/security/);
  await expect(first.page.getByRole("heading", { name: "Set up two-factor" })).toBeVisible();
  const setupRequired = await first.page.request.get("/api/v1/withdrawals");
  expect(setupRequired.status()).toBe(403);
  expect((await setupRequired.json()).code).toBe("MFA_SETUP_REQUIRED");

  // Enrol through the page: the manual key is what an authenticator app would scan.
  await first.page.getByRole("button", { name: "Start setup" }).click();
  const key = (await first.page.locator("span.font-mono").first().textContent())!.trim();
  const device = new Authenticator(key, Math.floor(Date.now() / 30_000) - 1);
  await first.page.getByPlaceholder("123456").fill(await device.next());
  await first.page.getByRole("button", { name: "Confirm and turn on" }).click();
  await expect(first.page.getByRole("heading", { name: "Save your recovery codes" })).toBeVisible();
  await first.page.getByRole("button", { name: "I saved them, continue" }).click();
  await first.page.waitForURL(/\/admin\/dashboard/);
  expect((await first.page.request.get("/api/v1/withdrawals")).status()).toBe(200);

  // The secret is stored encrypted, not as the key the authenticator holds.
  const cred = await (await db()).collection("mfa_credentials").findOne({ enabledAt: { $exists: true }, "secret.data": { $exists: true } });
  expect(cred).not.toBeNull();
  expect(JSON.stringify(cred)).not.toContain(key);

  // A new sign-in (a new session) has the right password and is still shut out until a code is entered.
  const second = await signedIn(browser, admin);
  await openAdmin(second.page, "/admin/dashboard");
  await expect(second.page).toHaveURL(/\/admin\/security/);
  await expect(second.page.getByRole("heading", { name: "Enter your code" })).toBeVisible();
  const needsCode = await second.page.request.get("/api/v1/withdrawals");
  expect(needsCode.status()).toBe(403);
  expect((await needsCode.json()).code).toBe("MFA_REQUIRED");

  // A wrong code is rejected and changes nothing.
  await second.page.getByPlaceholder("123456").fill(device.wrongCode());
  await second.page.getByRole("button", { name: "Verify" }).click();
  await expect(second.page.getByText("That code is not right")).toBeVisible();
  await expect(second.page).toHaveURL(/\/admin\/security/);
  expect((await second.page.request.get("/api/v1/withdrawals")).status()).toBe(403);

  // The right code opens the admin area.
  await second.page.getByPlaceholder("123456").fill(await device.next());
  await second.page.getByRole("button", { name: "Verify" }).click();
  await second.page.waitForURL(/\/admin\/dashboard/);
  expect((await second.page.request.get("/api/v1/withdrawals")).status()).toBe(200);

  // A code works once: a third sign-in cannot reuse the one just spent.
  const third = await signedIn(browser, admin);
  await openAdmin(third.page, "/admin/security");
  await third.page.getByPlaceholder("123456").fill(device.lastCode);
  await third.page.getByRole("button", { name: "Verify" }).click();
  await expect(third.page.getByText("That code is not right")).toBeVisible();
  expect((await third.page.request.get("/api/v1/withdrawals")).status()).toBe(403);

  for (const c of [first, second, third]) await c.context.close();
});
