import { readFile } from "node:fs/promises";
import bn from "../messages/bn.json";
import { notBangla } from "./bangla";
import { expect, test, type Page } from "./fixtures";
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

/** Everything on one phone: it cannot scan its own screen, may reload the page while the other app is open, and has a Bangla keyboard. */
test("an admin sets up two-factor with only a phone, in Bangla", async ({ browser, request }) => {
  const t = bn.adminSecurity;
  const banglaDigits = (code: string) => code.replace(/\d/g, (d) => "০১২৩৪৫৬৭৮৯"[Number(d)]);
  const admin = await makeAdmin(request);
  const { context, page } = await signedIn(browser, admin);
  const baseURL = new URL(page.url()).origin;
  await context.addCookies([{ name: "NEXT_LOCALE", value: "bn", url: baseURL }]);
  await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: baseURL });
  const copied = () => page.evaluate(() => navigator.clipboard.readText());
  await page.setViewportSize({ width: 390, height: 844 });

  await openAdmin(page, "/admin/dashboard");
  await expect(page).toHaveURL(/\/admin\/security/);
  await expect(page.getByRole("heading", { name: t.setupTitle })).toBeVisible();
  await page.getByRole("button", { name: t.start }).click();

  // The key goes to the app through a link, or by copying it.
  const key = (await page.locator("span.font-mono").first().textContent())!.trim();
  const link = page.getByRole("link", { name: t.openApp });
  await expect(link).toBeVisible();
  const uri = new URL((await link.getAttribute("href"))!);
  expect(uri.protocol).toBe("otpauth:");
  expect(uri.searchParams.get("secret")).toBe(key);
  await page.getByRole("button", { name: t.copyKey }).click();
  await expect(page.getByRole("button", { name: t.copied })).toBeVisible();
  expect(await copied()).toBe(key);
  // The key itself and the names of the apps are the only Latin text.
  expect((await notBangla(page)).filter((s) => !s.includes(key) && !s.includes("Google Authenticator"))).toEqual([]);

  // Back from the other app the page was reloaded: it asks for the code and does not show the key, or make a new one.
  await page.reload();
  await expect(page.getByText(t.startedBody)).toBeVisible();
  await expect(page.getByText(key)).toHaveCount(0);
  const device = new Authenticator(key, Math.floor(Date.now() / 30_000) - 1);
  await page.getByLabel(t.codeLabel).fill(banglaDigits(device.wrongCode()));
  await page.getByRole("button", { name: t.confirm }).click();
  await expect(page.getByText(bn.errors.MFA_CODE_WRONG)).toBeVisible();
  await page.getByLabel(t.codeLabel).fill(banglaDigits(await device.next()));
  await page.getByLabel(t.codeLabel).press("Enter");

  // The recovery codes can be copied, or kept as a file.
  await expect(page.getByRole("heading", { name: t.recoveryTitle })).toBeVisible();
  const codes = await page.getByRole("listitem").allTextContents();
  expect(codes).toHaveLength(10);
  await page.getByRole("button", { name: t.copyCodes }).click();
  await expect(page.getByRole("button", { name: t.copied })).toBeVisible();
  expect(await copied()).toBe(codes.join("\n"));
  const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("link", { name: t.download }).click()]);
  expect(file.suggestedFilename()).toBe("taskhub-recovery-codes.txt");
  expect(await readFile(await file.path(), "utf8")).toContain(codes.join("\n"));
  await page.getByRole("button", { name: t.saved }).click();
  await page.waitForURL(/\/admin\/dashboard/);

  // The next sign-in takes a code in Bangla digits too.
  const next = await signedIn(browser, admin);
  await next.context.addCookies([{ name: "NEXT_LOCALE", value: "bn", url: baseURL }]);
  await openAdmin(next.page, "/admin/security");
  await next.page.getByLabel(t.verifyLabel).fill(banglaDigits(await device.next()));
  await next.page.getByRole("button", { name: t.verify }).click();
  await next.page.waitForURL(/\/admin\/dashboard/);
  await context.close();
  await next.context.close();
});
