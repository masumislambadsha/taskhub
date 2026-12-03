import { randomBytes } from "node:crypto";
import { expect, type APIRequestContext, type Browser, type BrowserContext, type Page } from "@playwright/test";
import mongoose from "mongoose";

export const PASSWORD = "E2e-pass-1234";

/** Unique data per run, so tests never depend on each other or on earlier runs. */
export const unique = (prefix: string) => `${prefix}-${randomBytes(4).toString("hex")}`;

export interface TestUser {
  name: string;
  email: string;
  role: "worker" | "buyer";
}

/** Creates an account through the public sign-up API (the same one the form uses). */
export async function register(request: APIRequestContext, role: "worker" | "buyer", label: string = role, deviceId?: string): Promise<TestUser> {
  const id = unique(label);
  const user: TestUser = { name: `E2E ${id}`, email: `${id}@e2e.test`, role };
  const res = await request.post("/api/v1/auth/register", {
    data: { name: user.name, email: user.email, password: PASSWORD, confirmPassword: PASSWORD, role },
    headers: { "x-device-id": deviceId ?? `e2e-device-${randomBytes(6).toString("hex")}` },
  });
  expect(res.status(), await res.text()).toBe(201);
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
export async function signedIn(browser: Browser, user: TestUser): Promise<{ context: BrowserContext; page: Page }> {
  // Every simulated person gets their own IP, as real people have, so the per-IP login limit is
  // not shared between them. The limits themselves stay switched on.
  const ip = `10.${randomBytes(1)[0]}.${randomBytes(1)[0]}.${1 + (randomBytes(1)[0] % 250)}`;
  const context = await browser.newContext({ extraHTTPHeaders: { "x-real-ip": ip } });
  const page = await context.newPage();
  await login(page, user);
  return { context, page };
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
