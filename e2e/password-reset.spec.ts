import { expect, test } from "./fixtures";
import { mailTo, register, signedIn, unique, userDoc } from "./helpers";

/**
 * "Forgot password", from the form to signing in with the new password, on a page switched to Bangla. The account has no
 * saved language (this sign-up sends none, and an account made by Google starts with none), so only the page that asks
 * knows which language the email should have.
 */
test("a forgotten password is replaced through the emailed link, in the language of the page", async ({ browser, request }) => {
  const buyer = await register(request, "buyer", "forgot");
  expect((await userDoc(buyer.email))?.locale).toBeUndefined();
  const elsewhere = await signedIn(browser, buyer); // another device, still signed in with the old password

  const context = await browser.newContext({ extraHTTPHeaders: { "x-real-ip": `10.9.${Math.floor(Math.random() * 250)}.${1 + Math.floor(Math.random() * 250)}` } });
  const page = await context.newPage();
  await page.goto("/login");
  await page.waitForLoadState("networkidle"); // hydrated: the buttons and forms are handled by the page, not the browser
  await page.getByRole("button", { name: "বাংলা" }).click();
  await page.getByRole("link", { name: "পাসওয়ার্ড ভুলে গেছেন?" }).click();
  await page.getByLabel("ইমেইল ঠিকানা").fill(buyer.email);
  await page.getByRole("button", { name: "রিসেট লিংক পাঠান" }).click();
  await expect(page.getByRole("heading", { name: "আপনার ইনবক্স দেখুন" })).toBeVisible();

  const mail = await mailTo(buyer.email, "আপনার টাস্কহাব পাসওয়ার্ড রিসেট করুন");
  const link = /href="([^"]+\/reset-password\?token=[a-f0-9]{64})"/.exec(mail.html)![1];
  const password = unique("New-pass");
  const useLink = async () => {
    await page.goto(link);
    await page.waitForLoadState("networkidle");
    await page.getByLabel("নতুন পাসওয়ার্ড").fill(password);
    await page.getByLabel("পাসওয়ার্ড নিশ্চিত করুন").fill(password);
    await page.getByRole("button", { name: "পাসওয়ার্ড রিসেট করুন" }).click();
  };
  await useLink();
  await expect(page.getByRole("heading", { name: "পাসওয়ার্ড বদলানো হয়েছে" })).toBeVisible();
  await page.waitForURL("**/login");
  expect((await elsewhere.page.request.get("/api/auth/me")).status()).toBe(401); // the old session is over

  await page.getByPlaceholder("you@example.com").fill(buyer.email);
  await page.getByPlaceholder("••••••••").fill(password);
  await page.locator("form button[type=submit]").click();
  await page.waitForURL(/\/buyer\/dashboard/);

  // The link works once. The second try changes nothing: this session, made with the new password, goes on.
  await useLink();
  await expect(page.getByText("এই রিসেট লিংকটি অবৈধ বা মেয়াদোত্তীর্ণ। নতুন একটি চেয়ে নিন।")).toBeVisible();
  expect((await page.request.get("/api/auth/me")).status()).toBe(200);
  await context.close();
  await elsewhere.context.close();
});
