import { expect, test, type Page } from "@playwright/test";
import { PASSWORD, register, unique } from "./helpers";

/**
 * An account gets 5 sign-in attempts per 15 minutes (the limit stays switched on in the e2e stack). The
 * sixth is refused before the password is even checked, and the login page says how long to wait, in the
 * visitor's language.
 */
async function tryPassword(page: Page, email: string, password: string) {
  await page.getByPlaceholder("you@example.com").fill(email);
  await page.getByPlaceholder("••••••••").fill(password);
  // The wait has its own short timeout, so a real problem fails in seconds instead of running into the five-minute test limit.
  await Promise.all([
    page.waitForResponse((r) => r.url().includes("/api/auth/callback/credentials"), { timeout: 30_000 }),
    // Enter in the password field, not a click on the button: after a few failures the error toasts stack on top of
    // the button and a click lands on a toast.
    page.getByPlaceholder("••••••••").press("Enter"),
  ]);
}

test("the sixth sign-in attempt is refused with the wait, in English", async ({ browser, request }) => {
  const user = await register(request, "worker");
  const ctx = await browser.newContext({ extraHTTPHeaders: { "x-real-ip": `10.7.${Math.floor(Math.random() * 250)}.${1 + Math.floor(Math.random() * 250)}` } });
  const page = await ctx.newPage();
  await page.goto("/login");
  await page.waitForLoadState("networkidle"); // hydrated: the form submit is handled by the page, not the browser

  for (let i = 1; i <= 5; i++) {
    await tryPassword(page, user.email, `Wrong-pass-${i}`);
    await expect(page.getByText("Invalid credentials or account suspended").first()).toBeVisible();
  }
  // Even the right password is refused now, with the wait instead of "invalid".
  await tryPassword(page, user.email, PASSWORD);
  await expect(page.getByText(/Too many attempts\. Try again in 1[45] minutes\./)).toBeVisible();
  expect(new URL(page.url()).pathname).toBe("/login");
  await ctx.close();
});

test("the same refusal is shown in Bangla", async ({ browser, request }) => {
  const user = await register(request, "worker");
  const ctx = await browser.newContext({
    locale: "bn-BD",
    extraHTTPHeaders: { "accept-language": "bn-BD,bn;q=0.9", "x-real-ip": `10.8.${Math.floor(Math.random() * 250)}.${1 + Math.floor(Math.random() * 250)}` },
  });
  const page = await ctx.newPage();
  await page.goto("/login");
  await page.waitForLoadState("networkidle"); // hydrated: the form submit is handled by the page, not the browser
  await expect(page.getByRole("heading", { name: "আবার স্বাগতম" })).toBeVisible();

  for (let i = 1; i <= 5; i++) {
    await tryPassword(page, user.email, `Wrong-pass-${i}`);
    await expect(page.getByText("ভুল তথ্য অথবা অ্যাকাউন্ট স্থগিত").first()).toBeVisible();
  }
  await tryPassword(page, user.email, PASSWORD);
  // The minutes are shown in Bangla digits (১৪ or ১৫).
  await expect(page.getByText(/অনেকবার চেষ্টা হয়েছে। (১৪|১৫) মিনিট পরে আবার চেষ্টা করুন।/)).toBeVisible();
  await ctx.close();
});

test("the token sign-in API answers 429 with Retry-After and a readable message", async ({ request }) => {
  const user = await register(request, "buyer");
  const headers = { "x-real-ip": `10.9.${Math.floor(Math.random() * 250)}.${1 + Math.floor(Math.random() * 250)}` };
  for (let i = 0; i < 5; i++) {
    const res = await request.post("/api/v1/auth/login", { data: { email: user.email, password: unique("wrong-pass") }, headers });
    expect(res.status()).toBe(401);
  }
  const blocked = await request.post("/api/v1/auth/login", { data: { email: user.email, password: PASSWORD }, headers });
  expect(blocked.status()).toBe(429);
  expect(Number(blocked.headers()["retry-after"])).toBeGreaterThan(800);
  const body = await blocked.json();
  expect(body.error).toMatch(/^Too many requests\. Try again in 1[45] minutes\.$/);
  expect(body.retryAfterSeconds).toBeGreaterThan(800);
});
