import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { approveWorker, register, signedIn, signedInAs, unique } from "./helpers";

const BASE_URL = process.env.E2E_BASE_URL ?? "http://localhost:3100";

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
  await context.addCookies([{ name: "NEXT_LOCALE", value: "bn", url: BASE_URL }]);
  await page.goto("/register");
  await expect(page.getByRole("heading", { name: "টাস্কহাবে যোগ দিন" })).toBeVisible();
  await page.goto("/forgot-password");
  await expect(page.getByRole("heading", { name: "পাসওয়ার্ড ভুলে গেছেন?" })).toBeVisible();
  await page.goto("/reset-password");
  await expect(page.getByRole("heading", { name: "লিংকটি সঠিক নয়" })).toBeVisible();
  // The page the mobile app opens for its Google sign-in.
  await page.goto("/auth/mobile-google");
  await expect(page.getByRole("heading", { name: "অ্যাপে যেতে সাইন ইন করুন" })).toBeVisible();
});

test("the buyer and worker dashboards show Bangla and Bangla digits", async ({ browser }) => {
  for (const role of ["buyer", "worker"] as const) {
    const { context, page } = await signedInAs(browser, role);
    await context.addCookies([{ name: "NEXT_LOCALE", value: "bn", url: BASE_URL }]);
    await page.goto(`/${role}/dashboard`);
    await expect(page.getByText("আবার স্বাগতম").first()).toBeVisible();
    await expect(page.getByText("সারসংক্ষেপ").or(page.getByText("পারফরম্যান্স")).first()).toBeVisible();
    await context.close();
  }
});

test("the landing page follows the chosen language, including the FAQ", async ({ page, context }) => {
  await context.addCookies([{ name: "NEXT_LOCALE", value: "bn", url: BASE_URL }]);
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await expect(page.getByRole("heading", { level: 1 })).toContainText("মাইক্রো টাস্ক করে আয় করুন");
  // Scoped to <main> as well: the streamed hidden copy of the page (see e2e/fixtures.ts) has its own, inaccessible <main>.
  await expect(page.getByRole("main").getByText("আমি আমার আয় কীভাবে উত্তোলন করব?")).toBeVisible();
  await expect(page.getByRole("link", { name: "এখনই শুরু করুন" })).toBeVisible();
  await expect(page.getByText("Precision Engineering")).toHaveCount(0);
});

test("the worker submissions page follows the chosen language", async ({ browser, request }) => {
  const user = await register(request, "worker");
  await approveWorker(user.email);
  const { context, page } = await signedIn(browser, user);
  await context.addCookies([{ name: "NEXT_LOCALE", value: "bn", url: BASE_URL }]);
  await page.goto("/worker/submissions");
  await expect(page.getByRole("heading", { name: "আমার সাবমিশন" })).toBeVisible();
  await expect(page.getByRole("button", { name: "অপেক্ষমাণ" })).toBeVisible();
  await expect(page.getByText("এখনও কোনো সাবমিশন নেই").first()).toBeVisible();
  await context.close();
});

test("the worker task list and task page follow the chosen language", async ({ browser, request }) => {
  const buyer = await register(request, "buyer");
  const b = await signedIn(browser, buyer);
  const title = unique("Bangla task");
  const created = await b.page.request.post("/api/v1/tasks", {
    data: {
      title,
      details: "A task for the language test, long enough to pass validation.",
      category: "Other",
      requiredWorkers: 2,
      payableAmount: 5,
      completionDate: new Date(Date.now() + 7 * 86400000).toISOString(),
      submissionInfo: "A screenshot please.",
    },
    headers: { "idempotency-key": unique("task") },
  });
  expect(created.status(), await created.text()).toBe(201);
  const task = await created.json();
  await b.context.close();

  const worker = await register(request, "worker");
  await approveWorker(worker.email);
  const { context, page } = await signedIn(browser, worker);
  await context.addCookies([{ name: "NEXT_LOCALE", value: "bn", url: BASE_URL }]);
  await page.goto("/worker/tasks");
  await expect(page.getByText("আপনার দক্ষতার সাথে মানানসই টাস্ক খুঁজুন").first()).toBeVisible();
  await page.goto(`/worker/tasks/${task._id}`);
  await expect(page.getByRole("heading", { name: "আপনার কাজ জমা দিন" })).toBeVisible();
  await expect(page.getByRole("button", { name: "কাজ জমা দিন" })).toBeVisible();
  await context.close();
});

test("the worker earnings, withdrawals and confirmation pages follow the chosen language", async ({ browser }) => {
  const { context, page } = await signedInAs(browser, "worker");
  await context.addCookies([{ name: "NEXT_LOCALE", value: "bn", url: BASE_URL }]);
  await page.goto("/worker/earnings");
  await expect(page.getByRole("heading", { name: "আয়ের পোর্টাল" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "সাম্প্রতিক কয়েন লেনদেন" })).toBeVisible();
  await page.goto("/worker/withdrawals");
  await expect(page.getByRole("heading", { name: "উত্তোলন", exact: true })).toBeVisible();
  await expect(page.getByText("এখনও কোনো উত্তোলনের অনুরোধ নেই").first()).toBeVisible();
  await page.goto("/worker/withdrawals/confirm");
  await expect(page.getByText("এই নিশ্চিতকরণ লিংকটি অসম্পূর্ণ").first()).toBeVisible();
  await context.close();
});

test("the worker verification and settings pages follow the chosen language", async ({ browser, request }) => {
  const worker = await register(request, "worker");
  const { context, page } = await signedIn(browser, worker);
  await context.addCookies([{ name: "NEXT_LOCALE", value: "bn", url: BASE_URL }]);
  await page.goto("/worker/verification");
  await expect(page.getByRole("heading", { name: "যাচাইকরণ" })).toBeVisible();
  await expect(page.getByText("১. আপনার সম্পর্কে").first()).toBeVisible();
  await page.goto("/worker/settings");
  await expect(page.getByRole("heading", { name: "সেটিংস" })).toBeVisible();
  await expect(page.getByText("পাসওয়ার্ড বদলান").first()).toBeVisible();
  await expect(page.getByRole("button", { name: "নোটিফিকেশন চালু করুন" })).toBeVisible();
  await context.close();
});

test("the worker profile page follows the chosen language", async ({ browser, request }) => {
  const worker = await register(request, "worker");
  await approveWorker(worker.email);
  const { context, page } = await signedIn(browser, worker);
  await context.addCookies([{ name: "NEXT_LOCALE", value: "bn", url: BASE_URL }]);
  await page.goto("/worker/profile");
  await expect(page.getByRole("heading", { name: /^ব্যাজ/ })).toBeVisible();
  await expect(page.getByText("নতুন", { exact: true }).first()).toBeVisible();
  await page.getByRole("button", { name: "প্রোফাইল সম্পাদনা" }).click();
  await expect(page.getByRole("button", { name: "পরিবর্তন সংরক্ষণ করুন" })).toBeVisible();
  await context.close();
});

test("the messages page follows the chosen language", async ({ browser, request }) => {
  const worker = await register(request, "worker");
  await approveWorker(worker.email);
  const { context, page } = await signedIn(browser, worker);
  await context.addCookies([{ name: "NEXT_LOCALE", value: "bn", url: BASE_URL }]);
  await page.goto("/worker/messages");
  await expect(page.getByRole("heading", { name: "বার্তা" })).toBeVisible();
  await expect(page.getByText("এখনও কোনো কথোপকথন নেই").first()).toBeVisible();
  await context.close();
});

test("the buyer task list, task page and submissions page follow the chosen language", async ({ browser, request }) => {
  const buyer = await register(request, "buyer");
  const { context, page } = await signedIn(browser, buyer);
  const created = await page.request.post("/api/v1/tasks", {
    data: {
      title: unique("Buyer bangla task"),
      details: "A task for the language test, long enough to pass validation.",
      category: "Other",
      requiredWorkers: 2,
      payableAmount: 5,
      completionDate: new Date(Date.now() + 7 * 86400000).toISOString(),
      submissionInfo: "A screenshot please.",
    },
    headers: { "idempotency-key": unique("task") },
  });
  expect(created.status(), await created.text()).toBe(201);
  const task = await created.json();
  await context.addCookies([{ name: "NEXT_LOCALE", value: "bn", url: BASE_URL }]);
  await page.goto("/buyer/tasks");
  await expect(page.getByRole("heading", { name: "আমার টাস্ক" })).toBeVisible();
  await page.goto(`/buyer/tasks/${task._id}`);
  await expect(page.getByRole("heading", { name: "টাস্কের বিবরণ" })).toBeVisible();
  await expect(page.getByText("এখনও কোনো সাবমিশন নেই", { exact: false }).first()).toBeVisible();
  await page.goto("/buyer/submissions");
  await expect(page.getByRole("heading", { name: "সাবমিশন রিভিউ" })).toBeVisible();
  await expect(page.getByText("কোনো অপেক্ষমাণ সাবমিশন নেই").first()).toBeVisible();
  await context.close();
});

test("the buyer coins, payments, disputes and profile pages follow the chosen language", async ({ browser, request }) => {
  const buyer = await register(request, "buyer");
  const { context, page } = await signedIn(browser, buyer);
  await context.addCookies([{ name: "NEXT_LOCALE", value: "bn", url: BASE_URL }]);
  await page.goto("/buyer/coins");
  await expect(page.getByRole("heading", { name: "কয়েন কিনুন" })).toBeVisible();
  await expect(page.getByRole("button", { name: "এখনই কিনুন" }).first()).toBeVisible();
  await page.goto("/buyer/payments");
  await expect(page.getByRole("heading", { name: "পেমেন্টের ইতিহাস" })).toBeVisible();
  await expect(page.getByText("এখনও কোনো পেমেন্ট নেই").first()).toBeVisible();
  await page.goto("/buyer/disputes");
  await expect(page.getByRole("heading", { name: "বিরোধ" })).toBeVisible();
  await expect(page.getByText("কোনো বিরোধ নেই").first()).toBeVisible();
  await page.goto("/buyer/profile");
  await expect(page.getByText("পোস্ট করা টাস্ক").first()).toBeVisible();
  await context.close();
});

test("the buyer new-task, edit and bulk-upload pages follow the chosen language", async ({ browser, request }) => {
  const buyer = await register(request, "buyer");
  const { context, page } = await signedIn(browser, buyer);
  const created = await page.request.post("/api/v1/tasks", {
    data: {
      title: unique("Edit bangla task"),
      details: "A task for the language test, long enough to pass validation.",
      category: "Other",
      requiredWorkers: 1,
      payableAmount: 5,
      completionDate: new Date(Date.now() + 7 * 86400000).toISOString(),
      submissionInfo: "A screenshot please.",
    },
    headers: { "idempotency-key": unique("task") },
  });
  const task = await created.json();
  await context.addCookies([{ name: "NEXT_LOCALE", value: "bn", url: BASE_URL }]);
  await page.goto("/buyer/tasks/new");
  await expect(page.getByRole("heading", { name: "নতুন টাস্ক পোস্ট করুন" })).toBeVisible();
  await expect(page.getByText("এআই দিয়ে লিখুন (ঐচ্ছিক)").first()).toBeVisible();
  await expect(page.getByRole("button", { name: /টাস্ক পোস্ট করুন \(/ })).toBeVisible();
  await page.goto(`/buyer/tasks/${task._id}/edit`);
  await expect(page.getByRole("heading", { name: "টাস্ক সম্পাদনা" })).toBeVisible();
  await page.goto("/buyer/tasks/bulk");
  await expect(page.getByRole("heading", { name: "একসাথে অনেক টাস্ক পোস্ট করুন" })).toBeVisible();
  await context.close();
});

test("the shared worker widgets follow the chosen language", async ({ browser, request }) => {
  const worker = await register(request, "worker");
  await approveWorker(worker.email);
  const { context, page } = await signedIn(browser, worker);
  await context.addCookies([{ name: "NEXT_LOCALE", value: "bn", url: BASE_URL }]);
  await page.goto("/worker/dashboard");
  await expect(page.getByLabel("নোটিফিকেশন").first()).toBeVisible();
  await expect(page.getByText("আপনার স্তর: নতুন").first()).toBeVisible();
  await expect(page.getByText("ব্যাজ").first()).toBeVisible();
  await expect(page.getByText("বন্ধুদের আমন্ত্রণ জানান", { exact: false }).first()).toBeVisible();
  await context.close();
});

test("the public task list and task page follow the chosen language", async ({ browser, request }) => {
  const buyer = await register(request, "buyer");
  const { context, page } = await signedIn(browser, buyer);
  const title = unique("Public bangla task");
  const created = await page.request.post("/api/v1/tasks", {
    data: {
      title,
      details: "A task for the language test, long enough to pass validation.",
      category: "Data Entry",
      requiredWorkers: 3,
      payableAmount: 12,
      completionDate: new Date(Date.now() + 7 * 86400000).toISOString(),
      submissionInfo: "A screenshot please.",
    },
    headers: { "idempotency-key": unique("task") },
  });
  expect(created.status(), await created.text()).toBe(201);
  const task = await created.json();
  await context.close();

  const visitor = await browser.newContext({ baseURL: BASE_URL });
  await visitor.addCookies([{ name: "NEXT_LOCALE", value: "bn", url: BASE_URL }]);
  const p = await visitor.newPage();
  await p.goto("/tasks");
  await expect(p.getByRole("heading", { name: "আপনার পরবর্তী টাস্ক খুঁজুন" })).toBeVisible();
  await expect(p.getByLabel("ক্যাটেগরি অনুযায়ী ফিল্টার")).toBeVisible();
  await expect(p.getByText("টি খোলা টাস্ক").first()).toBeVisible();
  await p.goto(`/tasks/${task._id}`);
  await expect(p.getByRole("heading", { name: title })).toBeVisible();
  await expect(p.getByText("বিবরণ / সারসংক্ষেপ").first()).toBeVisible();
  await expect(p.getByText("ডেটা এন্ট্রি").first()).toBeVisible();
  await expect(p.getByRole("link", { name: "আবেদনের জন্য কর্মী হিসেবে সাইন আপ করুন" })).toBeVisible();
  await visitor.close();
});

test("the public leaderboard follows the chosen language", async ({ browser }) => {
  const visitor = await browser.newContext({ baseURL: BASE_URL });
  await visitor.addCookies([{ name: "NEXT_LOCALE", value: "bn", url: BASE_URL }]);
  const p = await visitor.newPage();
  await p.goto("/leaderboard");
  await expect(p.getByText("সেরা আয়কারীরা").first()).toBeVisible();
  await expect(p.getByText("পূর্ণ র‍্যাঙ্কিং").first()).toBeVisible();
  await expect(p.getByRole("link", { name: "টাস্ক দেখুন" })).toBeVisible();
  await visitor.close();
});

test("the public contact page follows the chosen language", async ({ browser }) => {
  const visitor = await browser.newContext({ baseURL: BASE_URL });
  await visitor.addCookies([{ name: "NEXT_LOCALE", value: "bn", url: BASE_URL }]);
  const p = await visitor.newPage();
  await p.goto("/contact");
  await expect(p.getByRole("heading", { name: "আপনার প্রকল্প নিয়ে কথা বলা যাক" })).toBeVisible();
  await p.getByRole("button", { name: "বার্তা পাঠান" }).click();
  await expect(p.getByText("নাম কমপক্ষে ২ অক্ষরের হতে হবে").first()).toBeVisible();
  await visitor.close();
});

test("the public support page follows the chosen language", async ({ browser }) => {
  const visitor = await browser.newContext({ baseURL: BASE_URL });
  await visitor.addCookies([{ name: "NEXT_LOCALE", value: "bn", url: BASE_URL }]);
  const p = await visitor.newPage();
  await p.goto("/support");
  await expect(p.getByText("সাহায্য করতে পারি?").first()).toBeVisible();
  await p.getByRole("button", { name: /কর্মী হিসেবে কীভাবে শুরু করব/ }).click();
  await expect(p.getByText("১০টি স্টার্টার কয়েন").first()).toBeVisible();
  await visitor.close();
});

test("the FAQ follows the chosen language and no longer makes the removed claims", async ({ browser }) => {
  const en = await browser.newContext({ baseURL: BASE_URL });
  const e = await en.newPage();
  await e.goto("/faq");
  await e.getByRole("button", { name: /Workers|For Workers/ }).first().click();
  await e.getByRole("button", { name: /Is there a limit to how much I can earn/ }).click();
  await expect(e.getByText("depends on your level").first()).toBeVisible();
  await expect(e.getByText("No limit at all")).toHaveCount(0);
  await expect(e.getByText("thousands of dollars")).toHaveCount(0);
  await en.close();

  const bn = await browser.newContext({ baseURL: BASE_URL });
  await bn.addCookies([{ name: "NEXT_LOCALE", value: "bn", url: BASE_URL }]);
  const p = await bn.newPage();
  await p.goto("/faq");
  await expect(p.getByText("আমাদের কাছে উত্তর আছে।").first()).toBeVisible();
  await p.getByRole("button", { name: /কীভাবে অ্যাকাউন্ট খুলব/ }).click();
  await expect(p.getByText("১০টি বিনামূল্যের কয়েন").first()).toBeVisible();
  await bn.close();
});

test("the How it works page follows the chosen language and no longer shows the unbacked payout time", async ({ browser }) => {
  const en = await browser.newContext({ baseURL: BASE_URL });
  const e = await en.newPage();
  await e.goto("/how-it-works");
  await expect(e.getByText("Withdrawal confirmation link").first()).toBeVisible();
  await expect(e.getByText("24h payout")).toHaveCount(0);
  await expect(e.getByText("Average processing time")).toHaveCount(0);
  await en.close();

  const bn = await browser.newContext({ baseURL: BASE_URL });
  await bn.addCookies([{ name: "NEXT_LOCALE", value: "bn", url: BASE_URL }]);
  const p = await bn.newPage();
  await p.goto("/how-it-works");
  await expect(p.getByText("নকশায় সহজ।").first()).toBeVisible();
  await expect(p.getByText("৪ ধাপে আয় শুরু করুন").first()).toBeVisible();
  await expect(p.getByText("১০টি স্টার্টার কয়েন").first()).toBeVisible();
  await bn.close();
});

test("the About page follows the chosen language and no longer shows made-up usage figures", async ({ browser }) => {
  const en = await browser.newContext({ baseURL: BASE_URL });
  const e = await en.newPage();
  await e.goto("/about");
  await expect(e.getByText("Withdrawal confirmation link").first()).toBeVisible();
  for (const gone of ["10K+", "3K+", "500+", "Tasks Completed", "Active Workers"]) await expect(e.getByText(gone)).toHaveCount(0);
  await en.close();

  const bn = await browser.newContext({ baseURL: BASE_URL });
  await bn.addCookies([{ name: "NEXT_LOCALE", value: "bn", url: BASE_URL }]);
  const p = await bn.newPage();
  await p.goto("/about");
  await expect(p.getByText("আমাদের গল্প").first()).toBeVisible();
  await expect(p.getByText("চারটি নীতির ওপর গড়া").first()).toBeVisible();
  await bn.close();
});

test("the admin dashboard and outbox follow the chosen language", async ({ browser }) => {
  const { context, page } = await signedInAs(browser, "admin");
  await context.addCookies([{ name: "NEXT_LOCALE", value: "bn", url: BASE_URL }]);
  await page.goto("/admin/dashboard");
  await expect(page.getByRole("heading", { name: "অ্যাডমিন ড্যাশবোর্ড" })).toBeVisible();
  await expect(page.getByText("মোট কর্মী").first()).toBeVisible();
  await page.goto("/admin/outbox");
  await expect(page.getByRole("heading", { name: "আউটবক্স" })).toBeVisible();
  await context.close();
});

test("the admin withdrawals and tasks pages follow the chosen language", async ({ browser }) => {
  const { context, page } = await signedInAs(browser, "admin");
  await context.addCookies([{ name: "NEXT_LOCALE", value: "bn", url: BASE_URL }]);
  await page.goto("/admin/withdrawals");
  await expect(page.getByRole("heading", { name: "উত্তোলন ব্যবস্থাপনা" })).toBeVisible();
  await expect(page.getByText("উত্তোলনের অনুরোধ দেখুন").first()).toBeVisible();
  await page.goto("/admin/tasks");
  await expect(page.getByRole("heading", { name: "টাস্ক ব্যবস্থাপনা" })).toBeVisible();
  await expect(page.getByText("সব অবস্থা").first()).toBeVisible();
  await context.close();
});

test("the admin worker-applications, fraud, audit and submissions pages follow the chosen language", async ({ browser }) => {
  const { context, page } = await signedInAs(browser, "admin");
  await context.addCookies([{ name: "NEXT_LOCALE", value: "bn", url: BASE_URL }]);
  await page.goto("/admin/worker-applications");
  await expect(page.getByText("ওয়ার্কার আবেদন").first()).toBeVisible();
  await page.goto("/admin/fraud");
  await expect(page.getByText("জালিয়াতির পতাকা").first()).toBeVisible();
  await page.goto("/admin/audit");
  await expect(page.getByText("অডিট লগ").first()).toBeVisible();
  await expect(page.getByText("কে, কখন, কী করেছেন এবং কেন").first()).toBeVisible();
  await page.goto("/admin/submissions");
  await expect(page.getByText("সব জমা").first()).toBeVisible();
  await expect(page.getByText("পর্যালোচনার অপেক্ষায়").first()).toBeVisible();
  await context.close();
});

test("the admin activity, profile and categories pages follow the chosen language", async ({ browser }) => {
  const { context, page } = await signedInAs(browser, "admin");
  await context.addCookies([{ name: "NEXT_LOCALE", value: "bn", url: BASE_URL }]);
  await page.goto("/admin/activity");
  await expect(page.getByRole("heading", { name: "কার্যকলাপের লগ" })).toBeVisible();
  await expect(page.getByText("সাম্প্রতিক কার্যকলাপ").first()).toBeVisible();
  await page.goto("/admin/profile");
  await expect(page.getByText("কর্মী ও ক্রেতা").first()).toBeVisible();
  await expect(page.getByText("অপেক্ষমাণ উত্তোলন").first()).toBeVisible();
  await page.goto("/admin/categories");
  await expect(page.getByRole("heading", { name: "ক্যাটাগরি ব্যবস্থাপনা" })).toBeVisible();
  await expect(page.getByText("সব ক্যাটাগরি").first()).toBeVisible();
  await context.close();
});

test("the admin users and stats pages follow the chosen language", async ({ browser }) => {
  const { context, page } = await signedInAs(browser, "admin");
  await context.addCookies([{ name: "NEXT_LOCALE", value: "bn", url: process.env.E2E_BASE_URL ?? BASE_URL }]);
  await page.goto("/admin/users");
  await expect(page.getByRole("heading", { name: "ব্যবহারকারী ব্যবস্থাপনা" })).toBeVisible();
  await expect(page.getByText("সব ভূমিকা").first()).toBeVisible();
  await page.goto("/admin/stats");
  await expect(page.getByRole("heading", { name: "বিস্তারিত বিশ্লেষণ" })).toBeVisible();
  await expect(page.getByText("প্ল্যাটফর্মের অবস্থা").first()).toBeVisible();
  await expect(page.getByText("জমার ধাপ").first()).toBeVisible();
  await expect(page.getByText("শেষ ৩০ দিন").first()).toBeVisible();
  await context.close();
});

test("the admin payment events, payments and disputes pages follow the chosen language", async ({ browser }) => {
  const { context, page } = await signedInAs(browser, "admin");
  await context.addCookies([{ name: "NEXT_LOCALE", value: "bn", url: BASE_URL }]);
  await page.goto("/admin/payment-events");
  await expect(page.getByRole("heading", { name: "পেমেন্ট ইভেন্ট" })).toBeVisible();
  await expect(page.getByText("শুধু যেসব ইভেন্টে জমা হয়নি").first()).toBeVisible();
  await page.goto("/admin/payments");
  await expect(page.getByRole("heading", { name: "প্ল্যাটফর্মের পেমেন্ট" })).toBeVisible();
  await page.goto("/admin/disputes");
  await expect(page.getByRole("heading", { name: "বিরোধ" })).toBeVisible();
  await expect(page.getByText("৪৮ ঘণ্টার বেশি পুরনো").first()).toBeVisible();
  await context.close();
});

test("server error codes and form validation sentences show in Bangla, and the API still sends the English sentence", async ({ browser, request, page, context }) => {
  // The API keeps the English sentence in `error` and adds a stable `code`.
  const taken = await register(request, "worker", "bn-codes");
  const bad = await request.post("/api/v1/auth/verify-email", { data: { token: "f".repeat(64) } });
  expect(bad.status()).toBe(400);
  expect(await bad.json()).toMatchObject({ error: "This verification link is invalid or has expired.", code: "VERIFICATION_TOKEN_INVALID" });

  // The registration form's Zod sentences are shown in Bangla.
  await context.addCookies([{ name: "NEXT_LOCALE", value: "bn", url: process.env.E2E_BASE_URL ?? "http://localhost:3100" }]);
  await page.goto("/register?role=worker");
  await page.locator('input[type="email"]').fill("x@y");
  await page.locator('input[type="password"]').first().fill("1");
  await page.locator('button[type="submit"]').click();
  await expect(page.getByText("একটি সঠিক ইমেইল ঠিকানা লিখুন").first()).toBeVisible();
  await expect(page.getByText("পাসওয়ার্ড অন্তত ৬ অক্ষরের হতে হবে").first()).toBeVisible();

  // A wrong current password comes back as a code and is shown in Bangla.
  await approveWorker(taken.email);
  const { context: ctx, page: settings } = await signedIn(browser, taken);
  await ctx.addCookies([{ name: "NEXT_LOCALE", value: "bn", url: process.env.E2E_BASE_URL ?? "http://localhost:3100" }]);
  await settings.goto("/worker/settings");
  await settings.waitForLoadState("networkidle");
  const pw = settings.locator('input[type="password"]');
  await pw.nth(1).fill("New-pass-1234");
  await pw.nth(2).fill("New-pass-1234");
  await pw.nth(0).fill("Wrong-pass-999");
  await expect(pw.nth(0)).toHaveValue("Wrong-pass-999");
  await settings.locator('form button[type="submit"]').first().click();
  await expect(settings.getByText("আপনার বর্তমান পাসওয়ার্ড সঠিক নয়।").first()).toBeVisible();
  await ctx.close();
});

test("the public help and blog pages follow the chosen language", async ({ browser }) => {
  const context = await browser.newContext();
  await context.addCookies([{ name: "NEXT_LOCALE", value: "bn", url: process.env.E2E_BASE_URL ?? "http://localhost:3100" }]);
  const page = await context.newPage();
  await page.goto("/help");
  await expect(page.getByText("সাহায্য", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("কয়েন ও দাম").first()).toBeVisible();
  // A help article is shown from its Bangla file, with Bangla digits.
  await page.goto("/help/withdrawals");
  await expect(page.getByText("ন্যূনতম পরিমাণ ও সীমা").first()).toBeVisible();
  await expect(page.getByText("২০০ কয়েন").first()).toBeVisible();
  await page.goto("/blog");
  await expect(page.getByText("আধুনিক টাস্ক অর্থনীতির জন্য কিছু কথা").first()).toBeVisible();
  await expect(page.getByText("বিশেষ লেখা").first()).toBeVisible();
  await context.close();
});

test("the admin support and AI spend pages follow the chosen language", async ({ browser }) => {
  const { context, page } = await signedInAs(browser, "admin");
  await context.addCookies([{ name: "NEXT_LOCALE", value: "bn", url: process.env.E2E_BASE_URL ?? "http://localhost:3100" }]);
  await page.goto("/admin/support");
  await expect(page.getByRole("heading", { name: "সাপোর্ট" })).toBeVisible();
  await expect(page.getByText("হেল্প বটের মতামত").first()).toBeVisible();
  await page.goto("/admin/ai-spend");
  await expect(page.getByRole("heading", { name: "এআই খরচ" })).toBeVisible();
  await expect(page.getByText("আজকের বাজেট").first()).toBeVisible();
  await context.close();
});

test("the Terms and Privacy pages are available in Bangla, where they say that the English version counts, and stay English by default", async ({ page, context }) => {
  const note = page.getByRole("note").filter({ hasText: "ইংরেজি সংস্করণটিই প্রযোজ্য হবে" });
  await page.goto("/terms");
  await expect(page.getByRole("heading", { name: /Terms of\s+Service/ })).toBeVisible();
  await expect(note).toHaveCount(0);

  await context.addCookies([{ name: "NEXT_LOCALE", value: "bn", url: BASE_URL }]);
  await page.goto("/terms");
  await expect(page.getByRole("heading", { name: /সেবার\s+শর্তাবলি/ })).toBeVisible();
  await expect(note).toBeVisible();
  await page.goto("/privacy");
  await expect(page.getByRole("heading", { name: /গোপনীয়তা\s+নীতি/ })).toBeVisible();
  await expect(note).toBeVisible();
});

/** Text with three or more English words in a row (a list of names has commas), except where the page itself says that a part is English. */
async function englishSentences(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const found = new Set<string>();
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const parent = node.parentElement;
      if (!parent || parent.closest("script, style, noscript, template, svg, [lang=en]")) continue;
      const text = (node.textContent ?? "").replace(/\s+/g, " ").trim();
      if (/[A-Za-z]{2,}(?: [A-Za-z'’-]{2,}){2,}/.test(text)) found.add(text.slice(0, 80));
    }
    return [...found];
  });
}

test("no English sentence is left on the public pages in Bangla", async ({ page, context }) => {
  await context.addCookies([{ name: "NEXT_LOCALE", value: "bn", url: BASE_URL }]);
  // Not the task list: buyers write their tasks in the language they like.
  const left: Record<string, string[]> = {};
  for (const path of ["/", "/about", "/how-it-works", "/faq", "/contact", "/support", "/leaderboard", "/terms", "/privacy", "/login", "/register", "/forgot-password", "/offline", "/no-such-page"]) {
    await page.goto(path);
    await expect(page.locator("html")).toHaveAttribute("lang", "bn");
    left[path] = await englishSentences(page);
    // Bangla letters are joined by a line, so the letter spacing of the English design must not reach them.
    const spaced = await page.evaluate(() => [...document.querySelectorAll('[class*="tracking-"]')].filter((el) => !el.closest("[lang=en]") && getComputedStyle(el).letterSpacing !== "normal").length);
    expect(spaced, `${path}: elements with letter spacing`).toBe(0);
  }
  expect(Object.fromEntries(Object.entries(left).filter(([, found]) => found.length > 0))).toEqual({});
});

test("the footer leads to the contact form and follows the chosen language", async ({ page, context }) => {
  await page.goto("/");
  const footer = page.getByRole("contentinfo");
  await expect(footer.getByRole("link", { name: "Write to us" })).toHaveAttribute("href", "/contact");
  // The old footer had an address without a mailbox and a download that no longer exists.
  await expect(footer).not.toContainText("@");
  await expect(footer.locator("a[download]")).toHaveCount(0);

  await context.addCookies([{ name: "NEXT_LOCALE", value: "bn", url: BASE_URL }]);
  await page.reload();
  await footer.getByRole("link", { name: "আমাদের লিখুন" }).click();
  await expect(page).toHaveURL(/\/contact$/);
  // The first card leads to the form on the same page.
  await page.getByRole("link", { name: /নিচের ফর্মটি ব্যবহার করুন/ }).click();
  await expect(page).toHaveURL(/\/contact#write$/);
  await expect(page.locator("#write").getByRole("textbox").first()).toBeInViewport();
});

test("an address that does not exist answers 404 with a page in the chosen language that leads on", async ({ page, context }) => {
  expect((await page.goto("/no-such-page"))?.status()).toBe(404);
  await expect(page.getByRole("heading", { name: "This page does not exist" })).toBeVisible();
  await context.addCookies([{ name: "NEXT_LOCALE", value: "bn", url: BASE_URL }]);
  await page.reload();
  await expect(page.getByRole("heading", { name: "এই পেজটি নেই" })).toBeVisible();
  await page.getByRole("link", { name: "খোলা টাস্ক দেখুন" }).click();
  await expect(page).toHaveURL(/\/tasks$/);
  // Inside a section of the site: the same message below the site's own header, not a second header with it.
  await page.goto("/blog/no-such-post");
  await expect(page.getByRole("heading", { name: "এই পেজটি নেই" })).toBeVisible();
  await expect(page.getByRole("contentinfo")).toBeVisible();
  await expect(page.getByRole("main").getByRole("link", { name: "TaskHub" })).toHaveCount(0);
});
