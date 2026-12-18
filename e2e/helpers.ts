import { randomBytes } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, type APIRequestContext, type Browser, type BrowserContext, type Page } from "@playwright/test";
import mongoose from "mongoose";
// The same TOTP code the app uses (RFC 6238, node:crypto only), so a test computes the code an authenticator app would show.
import { currentStep, totpForStep } from "../src/lib/totp";

export const PASSWORD = "E2e-pass-1234";

/** Unique data per run, so tests never depend on each other or on earlier runs. */
export const unique = (prefix: string) => `${prefix}-${randomBytes(4).toString("hex")}`;

export interface TestUser {
  name: string;
  email: string;
  role: "worker" | "buyer" | "admin";
}

/** The token in the link of the newest verification email sent to this address (read from the fake Resend). */
export async function verificationToken(email: string, subject = "Confirm your TaskHub email"): Promise<string> {
  const mail = await mailTo(email, subject);
  const token = /verify-email\?token=([a-f0-9]+)/.exec(mail.html)?.[1];
  expect(token, "the verification link in the email").toBeTruthy();
  return token!;
}

/** Opens the emailed verification link's API the way the page does: confirms the address and posts the sign-up coins. */
export async function verifyEmail(request: APIRequestContext, email: string, deviceId?: string): Promise<void> {
  // Same device header as the sign-up: a request without one is given a device cookie, which then wins over the header on later sign-ups.
  const res = await request.post("/api/v1/auth/verify-email", { data: { token: await verificationToken(email) }, ...(deviceId ? { headers: { "x-device-id": deviceId } } : {}) });
  expect(res.status(), await res.text()).toBe(200);
}

/**
 * Creates an account through the public sign-up API (the same one the form uses) and, unless `verify: false`, confirms
 * its address from the emailed link, so it has its sign-up coins and can earn, withdraw and top up like a real user.
 */
export async function register(request: APIRequestContext, role: "worker" | "buyer", label: string = role, deviceId?: string, opts: { verify?: boolean } = {}): Promise<TestUser> {
  const id = unique(label);
  const user: TestUser = { name: `E2E ${id}`, email: `${id}@e2e.test`, role };
  const device = deviceId ?? `e2e-device-${randomBytes(6).toString("hex")}`;
  const res = await request.post("/api/v1/auth/register", {
    data: { name: user.name, email: user.email, password: PASSWORD, confirmPassword: PASSWORD, role },
    headers: { "x-device-id": device },
  });
  expect(res.status(), await res.text()).toBe(201);
  if (opts.verify !== false) await verifyEmail(request, user.email, device);
  return user;
}

/** Signs in through the login form and waits for the dashboard. */
export async function login(page: Page, user: TestUser): Promise<void> {
  await page.goto("/login");
  await page.getByPlaceholder("you@example.com").fill(user.email);
  await page.getByPlaceholder("••••••••").fill(PASSWORD);
  await page.locator("form button[type=submit]").click();
  await page.waitForURL(new RegExp(`/${user.role}/`), { timeout: 60_000 });
}

/** A signed-in browser context for the user (each role gets its own, so sessions never mix). */
export async function signedIn(browser: Browser, user: TestUser, opts: { baseURL?: string } = {}): Promise<{ context: BrowserContext; page: Page }> {
  // Every simulated person gets their own IP, as real people have, so the per-IP login limit is
  // not shared between them. The limits themselves stay switched on.
  const ip = `10.${randomBytes(1)[0]}.${randomBytes(1)[0]}.${1 + (randomBytes(1)[0] % 250)}`;
  const context = await browser.newContext({ extraHTTPHeaders: { "x-real-ip": ip }, ...(opts.baseURL ? { baseURL: opts.baseURL } : {}) });
  const page = await context.newPage();
  await login(page, user);
  return { context, page };
}

/**
 * Saved logins (Playwright `storageState`). The `setup` project (`e2e/auth.setup.ts`) registers one shared account
 * per role, signs each in through the real form once, and writes the cookies here. Specs that only read pages reuse
 * them with `signedInAs`, so they skip the sign-in screen (and its per-IP login limit). Specs that change an
 * account's data keep making their own unique users with `register` and `signedIn`.
 */
export const AUTH_DIR = join(__dirname, ".auth");
export type SharedRole = "worker" | "buyer" | "admin";
export interface SharedAccounts {
  worker: TestUser;
  buyer: TestUser;
  admin: TestUser & { mfaSecret: string };
}
export const stateFile = (role: SharedRole) => join(AUTH_DIR, `${role}.json`);

export function sharedAccounts(): SharedAccounts {
  const file = join(AUTH_DIR, "accounts.json");
  if (!existsSync(file)) throw new Error("No saved logins: run the `setup` project first (npx playwright test --project=setup), or run a spec through `npm run test:e2e`.");
  return JSON.parse(readFileSync(file, "utf8")) as SharedAccounts;
}

/** A browser context that is already signed in as the shared account of that role (no trip through the sign-in form). */
export async function signedInAs(browser: Browser, role: SharedRole, opts: { baseURL?: string } = {}): Promise<{ context: BrowserContext; page: Page; user: TestUser }> {
  const ip = `10.${randomBytes(1)[0]}.${randomBytes(1)[0]}.${1 + (randomBytes(1)[0] % 250)}`;
  const context = await browser.newContext({ storageState: stateFile(role), extraHTTPHeaders: { "x-real-ip": ip }, ...(opts.baseURL ? { baseURL: opts.baseURL } : {}) });
  const page = await context.newPage();
  const user = sharedAccounts()[role];
  await page.goto(`/${role}/dashboard`);
  await expect(page).toHaveURL(new RegExp(`/${role}/dashboard`), { timeout: 30_000 });
  return { context, page, user };
}

let connected: Promise<typeof mongoose> | null = null;
export function db() {
  connected ??= mongoose.connect(process.env.E2E_MONGODB_URI!);
  return connected.then((m) => m.connection.db!);
}

export async function userDoc(email: string) {
  return (await db()).collection("users").findOne({ email });
}

/** Stands in for the admin approving a new worker (the admin screens need two-factor, which the e2e stack turns off). */
export async function approveWorker(email: string): Promise<void> {
  await (await db()).collection("users").updateOne({ email }, { $set: { workerStatus: "approved" } });
}

/** Gives a user coins directly (the ledger's cached balance), for setups that would otherwise need many tasks. */
export async function grantCoins(email: string, coins: number): Promise<void> {
  await (await db()).collection("users").updateOne({ email }, { $set: { coins } });
}

/**
 * An admin account. Sign-up only allows worker and buyer, so this registers a buyer and changes the role in
 * the database before the first sign-in (the way an operator would promote an account). Admin two-factor is NOT
 * switched off: the account has a password and nothing else until `enrollMfa` runs.
 */
export async function makeAdmin(request: APIRequestContext): Promise<TestUser> {
  const user = await register(request, "buyer", "admin");
  await (await db()).collection("users").updateOne({ email: user.email }, { $set: { role: "admin" } });
  return { ...user, role: "admin" };
}

/** An authenticator app: holds the secret and gives the next code the server will still accept. */
export class Authenticator {
  lastCode = "";
  constructor(
    public readonly secret: string,
    private lastStep = 0,
  ) {}

  /**
   * A fresh code. The server accepts the current 30-second step and one either side, and never accepts a step
   * twice, so this picks the oldest step it has not seen (or waits for the clock if all three were used).
   */
  async next(): Promise<string> {
    for (;;) {
      const step = Math.max(this.lastStep + 1, currentStep());
      if (step <= currentStep() + 1) {
        this.lastStep = step;
        this.lastCode = totpForStep(this.secret, step);
        return this.lastCode;
      }
      await new Promise((r) => setTimeout(r, 1000));
    }
  }

  /** A six-digit code that is not valid right now (so a "wrong code" check cannot pass by luck). */
  wrongCode(): string {
    const valid = [-1, 0, 1].map((d) => totpForStep(this.secret, currentStep() + d));
    return ["111111", "222222", "333333"].find((c) => !valid.includes(c))!;
  }
}

/** Sets up two-factor for the signed-in admin through the app's own endpoints, and returns their "authenticator". */
export async function enrollMfa(request: APIRequestContext): Promise<{ authenticator: Authenticator; recoveryCodes: string[] }> {
  const setup = await request.post("/api/v1/admin/mfa/setup");
  expect(setup.status(), await setup.text()).toBe(200);
  const { manualKey } = await setup.json();
  const authenticator = new Authenticator(manualKey, currentStep() - 1);
  const enabled = await request.post("/api/v1/admin/mfa/enable", { data: { code: await authenticator.next() } });
  expect(enabled.status(), await enabled.text()).toBe(200);
  return { authenticator, recoveryCodes: (await enabled.json()).recoveryCodes };
}

/** A new admin, signed in through the form, with two-factor set up and proven for this session. */
export async function adminSignedIn(browser: Browser, request: APIRequestContext) {
  const admin = await makeAdmin(request);
  const { context, page } = await signedIn(browser, admin);
  const { authenticator } = await enrollMfa(page.request);
  // Signing in lands on /admin/dashboard, which sends an admin without two-factor on to /admin/security. That chain may
  // still be running when enrolment finishes, and if it lands later it interrupts the test's next navigation. Let it
  // settle, then open the dashboard (retrying if a navigation is interrupted) so the caller starts from a settled page.
  await page.waitForLoadState("networkidle");
  await expect(async () => {
    await page.goto("/admin/dashboard");
    await expect(page).toHaveURL(/\/admin\/dashboard/, { timeout: 5_000 });
  }).toPass({ timeout: 30_000 });
  return { admin, context, page, authenticator };
}

export interface CaughtMail {
  id: string;
  to: string[];
  subject: string;
  html: string;
}

/** Waits for an email to this address in the test mail catcher (the fake Resend API started by run.ts) and returns the newest one. */
export async function mailTo(email: string, subjectIncludes = ""): Promise<CaughtMail> {
  let found: CaughtMail | undefined;
  await expect
    .poll(
      async () => {
        const res = await fetch(`${process.env.E2E_MAIL_URL}/_mail?to=${encodeURIComponent(email)}`);
        const all = (await res.json()) as CaughtMail[];
        found = all.filter((m) => m.subject.includes(subjectIncludes)).at(-1);
        return Boolean(found);
      },
      { message: `an email to ${email}`, timeout: 30_000 },
    )
    .toBe(true);
  return found!;
}

/** Creates a funded task through the API (as the buyer's signed-in page) and returns it. */
export async function createTask(page: Page, opts: { requiredWorkers?: number; payableAmount?: number; title?: string } = {}) {
  const title = opts.title ?? unique("E2E task");
  const res = await page.request.post("/api/v1/tasks", {
    data: {
      title,
      details: "Open the link, do the thing and send a screenshot as proof.",
      category: "Social Media",
      requiredWorkers: opts.requiredWorkers ?? 1,
      payableAmount: opts.payableAmount ?? 10,
      completionDate: new Date(Date.now() + 7 * 86400000).toISOString(),
      submissionInfo: "A screenshot.",
    },
    headers: { "idempotency-key": unique("task") },
  });
  expect(res.status(), await res.text()).toBe(201);
  return (await res.json()) as { _id: string; title: string };
}

/** A worker's notifications (newest first), as the app returns them. */
export async function notificationsOf(page: Page): Promise<{ message: string; actionRoute?: string }[]> {
  const res = await page.request.get("/api/v1/notifications");
  expect(res.status()).toBe(200);
  return res.json();
}
