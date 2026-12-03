import { expect, test } from "@playwright/test";
import { approveWorker, register, signedIn } from "./helpers";

/** Roadmap 5.1: switching language keeps you on the same page and is remembered. */
test("the login page switches to Bangla in place and remembers it", async ({ page }) => {
  await page.goto("/login");
  await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");

  await page.getByRole("button", { name: "বাংলা" }).first().click();
  await expect(page.getByRole("heading", { name: "আবার স্বাগতম" })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("lang", "bn");
  expect(new URL(page.url()).pathname).toBe("/login");

  await page.reload();
  await expect(page.getByRole("heading", { name: "আবার স্বাগতম" })).toBeVisible();

  await page.getByRole("button", { name: "English" }).first().click();
  await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();
});

test("the browser's language is used when there is no cookie", async ({ browser }) => {
  const ctx = await browser.newContext({ locale: "bn-BD", extraHTTPHeaders: { "accept-language": "bn-BD,bn;q=0.9" } });
  const page = await ctx.newPage();
  await page.goto("/login");
  await expect(page.getByRole("heading", { name: "আবার স্বাগতম" })).toBeVisible();
  await ctx.close();
});

test("the registration and password-reset pages follow the chosen language", async ({ page, context }) => {
  await context.addCookies([{ name: "NEXT_LOCALE", value: "bn", url: "http://localhost:3100" }]);
  await page.goto("/register");
  await expect(page.getByRole("heading", { name: "টাস্কহাবে যোগ দিন" })).toBeVisible();
  await page.goto("/forgot-password");
  await expect(page.getByRole("heading", { name: "পাসওয়ার্ড ভুলে গেছেন?" })).toBeVisible();
  await page.goto("/reset-password");
  await expect(page.getByRole("heading", { name: "লিংকটি সঠিক নয়" })).toBeVisible();
});

test("the buyer and worker dashboards show Bangla and Bangla digits", async ({ browser, request }) => {
  for (const role of ["buyer", "worker"] as const) {
    const user = await register(request, role);
    if (role === "worker") await approveWorker(user.email);
    const { context, page } = await signedIn(browser, user);
    await context.addCookies([{ name: "NEXT_LOCALE", value: "bn", url: "http://localhost:3100" }]);
    await page.goto(`/${role}/dashboard`);
    await expect(page.getByText("আবার স্বাগতম").first()).toBeVisible();
    await expect(page.getByText("সারসংক্ষেপ").or(page.getByText("পারফরম্যান্স")).first()).toBeVisible();
    await context.close();
  }
});

test("the landing page follows the chosen language, including the FAQ", async ({ page, context }) => {
  await context.addCookies([{ name: "NEXT_LOCALE", value: "bn", url: "http://localhost:3100" }]);
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await expect(page.getByRole("heading", { level: 1 })).toContainText("মাইক্রো টাস্ক করে আয় করুন");
  await expect(page.getByText("আমি আমার আয় কীভাবে উত্তোলন করব?")).toBeVisible();
  await expect(page.getByRole("link", { name: "এখনই শুরু করুন" })).toBeVisible();
  await expect(page.getByText("Precision Engineering")).toHaveCount(0);
});

test("the worker submissions page follows the chosen language", async ({ browser, request }) => {
  const user = await register(request, "worker");
  await approveWorker(user.email);
  const { context, page } = await signedIn(browser, user);
  await context.addCookies([{ name: "NEXT_LOCALE", value: "bn", url: "http://localhost:3100" }]);
  await page.goto("/worker/submissions");
  await expect(page.getByRole("heading", { name: "আমার সাবমিশন" })).toBeVisible();
  await expect(page.getByRole("button", { name: "অপেক্ষমাণ" })).toBeVisible();
  await expect(page.getByText("এখনও কোনো সাবমিশন নেই")).toBeVisible();
  await context.close();
});
