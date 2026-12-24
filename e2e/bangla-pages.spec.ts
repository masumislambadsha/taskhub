import { readdirSync } from "node:fs";
import { join } from "node:path";
import mongoose from "mongoose";
import type { Page } from "@playwright/test";
import { notBangla, writtenByPeople } from "./bangla";
import { expect, test } from "./fixtures";
import { adminSignedIn, approveWorker, db, grantCoins, register, signedIn, unique, userDoc } from "./helpers";

const BASE_URL = process.env.E2E_BASE_URL ?? "http://localhost:3100";

/** Every page of a route group, read from the code, so a new page is checked without anyone adding it here. */
function pagesOf(group: string): string[] {
  const root = join(__dirname, "../src/app", group);
  const walk = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name)) : e.name === "page.tsx" ? [dir] : []));
  return walk(root).map((d) => d.slice(root.length).replace(/\/\([^)]*\)/g, "") || "/").sort();
}

/**
 * One worker, one buyer, one admin with real data and one visitor open every page in Bangla. Anything still in English
 * fails here. `src/i18n/fixed-text.test.ts` finds sentences typed into the code; this finds what only shows with
 * data: a category, a status, a number, a sentence the server wrote.
 */
test("every page is Bangla in Bangla, with Bangla digits", async ({ browser, request }) => {
  test.setTimeout(300_000);
  const buyer = await register(request, "buyer");
  const worker = await register(request, "worker");
  await approveWorker(worker.email);
  await grantCoins(buyer.email, 5000);
  await grantCoins(worker.email, 900);
  const users = (await db()).collection("users");
  await users.updateOne({ email: buyer.email }, { $set: { name: "সালমা আক্তার" } });
  await users.updateOne({ email: worker.email }, { $set: { name: "রহিম উদ্দিন" } });
  const b = await signedIn(browser, buyer);
  const w = await signedIn(browser, worker);
  const bangla = [{ name: "NEXT_LOCALE", value: "bn", url: BASE_URL }];
  await b.context.addCookies(bangla);
  await w.context.addCookies(bangla);

  // Four tasks: one submission approved, one rejected and appealed, one waiting, one task without any.
  const post = async (page: Page, path: string, data: object) => {
    const res = await page.request.post(path, { data, headers: { "idempotency-key": unique("bn") } });
    expect(res.status(), `${path}: ${await res.text()}`).toBeLessThan(300);
    return res.json();
  };
  const submissions: string[] = [];
  let taskId = "";
  for (const [i, title] of ["পণ্যের ছবি বাছাই করুন", "ওয়েব পেজ পরীক্ষা করুন", "ছোট লেখা সম্পাদনা করুন", "অডিও শুনে লিখুন"].entries()) {
    const task = await post(b.page, "/api/v1/tasks", {
      title,
      details: "নির্দেশনা পড়ুন, কাজটি করুন এবং প্রমাণ পাঠান। এটি একটি পরীক্ষার টাস্ক।",
      category: ["Data Entry", "App Testing", "Writing & Reviews", "Video & Audio"][i],
      requiredWorkers: 3,
      payableAmount: 12,
      completionDate: new Date(Date.now() + 7 * 86400000).toISOString(),
      submissionInfo: "একটি স্ক্রিনশট পাঠান।",
    });
    taskId = task._id;
    if (i === 3) continue;
    await post(w.page, "/api/v1/submissions", { taskId, details: "কাজটি শেষ করেছি, প্রমাণ সঙ্গে দিলাম।", proofLinks: ["https://example.com/proof"] });
    submissions.push(String((await (await db()).collection("submissions").findOne({ taskId: new mongoose.Types.ObjectId(taskId) }))!._id));
  }
  const decide = (id: string, data: object) => b.page.request.patch(`/api/v1/submissions/${id}/status`, { data, headers: { "idempotency-key": unique("bn") } });
  expect((await decide(submissions[0], { action: "approve" })).status()).toBe(200);
  expect((await decide(submissions[1], { action: "reject", reason: "স্ক্রিনশটে শেষ পেজটি দেখা যাচ্ছে না, আবার দেখুন।" })).status()).toBe(200);
  await post(w.page, "/api/v1/disputes", { submissionId: submissions[1], statement: "স্ক্রিনশটে শেষ পেজটি পরিষ্কার দেখা যাচ্ছে, অনুগ্রহ করে আবার দেখুন।" });
  await post(b.page, "/api/v1/help/ticket", { message: "আমার শেষ পেমেন্টটি কোথায় দেখা যাবে, অনুগ্রহ করে জানাবেন।", conversation: [] });

  // A payout number typed on a Bangla keyboard is stored in the digits a payment app needs.
  await post(w.page, "/api/v1/withdrawals", { coinRequested: 200, paymentSystem: "bkash", accountNumber: "০১৭১২৩৪৫৬৭৮" });
  const withdrawals = (await db()).collection("withdrawals");
  expect((await withdrawals.findOne({ workerEmail: worker.email }))?.accountNumber).toBe("01712345678");
  await withdrawals.updateOne({ workerEmail: worker.email }, { $set: { status: "pending" } }); // as after the emailed link

  const now = new Date();
  const buyerId = (await userDoc(buyer.email))!._id;
  const workerId = (await userDoc(worker.email))!._id;
  await (await db()).collection("payments").insertMany(
    ["stripe", "bkash", "sslcommerz"].map((gateway) => ({ userId: buyerId, userEmail: buyer.email, coinsPurchased: 150, amount: 10, currency: "usd", gateway, status: "success", gatewayTransactionId: unique("txn"), createdAt: now, updatedAt: now })),
  );
  // A message from months ago, not read yet: "7 months ago" is a sentence too, and the number of unread ones.
  const longAgo = new Date(Date.now() - 217 * 86400000);
  await (await db()).collection("messages").insertOne({
    conversationId: `${taskId}_${[String(buyerId), String(workerId)].sort().join("_")}`,
    taskId: new mongoose.Types.ObjectId(taskId), senderId: workerId, receiverId: buyerId, senderName: "রহিম উদ্দিন", receiverName: "সালমা আক্তার",
    content: "আসসালামু আলাইকুম, একটি প্রশ্ন ছিল।", isRead: false, createdAt: longAgo, updatedAt: longAgo,
  });
  // A key, a webhook and one message of each kind. The address is one of our own machine, so nothing can leave it.
  await post(b.page, "/api/v1/api-keys", { name: "আমার ওয়েবসাইট", scopes: ["tasks:read", "submissions:review"] });
  const endpointId = new mongoose.Types.ObjectId();
  await (await db()).collection("webhook_endpoints").insertOne({ _id: endpointId, userId: buyerId, url: "https://127.0.0.1/hook", secret: { iv: "", tag: "", data: "" }, events: ["submission.created", "task.completed"], active: true, createdAt: now });
  await (await db()).collection("webhook_deliveries").insertMany([
    { event: "submission.created", status: "delivered", attempts: 1, lastStatus: 200 },
    { event: "submission.rejected", status: "failed", attempts: 8, lastStatus: 503, lastError: "the endpoint answered 503" },
    { event: "ping", status: "failed", attempts: 1, lastError: "timeout after 10 s" },
    { event: "task.completed", status: "pending", attempts: 0, endpointId: new mongoose.Types.ObjectId() },
  ].map((d, i) => ({ endpointId, userId: buyerId, eventKey: `bn:${i}`, payload: {}, redeliveries: 0, createdAt: now, ...d })));
  await (await db()).collection("fraud_flags").insertMany([
    { userId: workerId, submissionId: new mongoose.Types.ObjectId(submissions[2]), type: "duplicate_proof", severity: "high", evidence: { distance: 3, role: "copy", sameWorker: true, usernamesDiffer: true }, status: "open", createdAt: now },
    { userId: workerId, accountLevel: true, type: "shared_device", severity: "medium", evidence: { accounts: 3 }, status: "open", createdAt: now },
  ]);

  const a = await adminSignedIn(browser, request);
  await a.context.addCookies(bangla);
  const visitor = await browser.newContext({ baseURL: BASE_URL });
  await visitor.addCookies(bangla);
  const ticket = `/support/tickets/${(await (await db()).collection("support_tickets").findOne({ userId: buyerId }))!._id}`;
  const real = (path: string) => path.replace("/support/tickets/[id]", ticket).replace("/help/[slug]", "/help/coins").replace("/blog/[slug]", "/blog/micro-task-economy-2026").replace("[id]", taskId);

  const written = await writtenByPeople();
  const found: string[] = [];
  const visit = async (page: Page, group: string) => {
    const pages = pagesOf(group);
    expect(pages.length, `no pages found in ${group}`).toBeGreaterThan(0);
    for (const path of pages) {
      await page.goto(real(path));
      await page.waitForLoadState("networkidle").catch(() => undefined);
      // Still loading; the green dot on the home page pulses for good.
      await expect(page.locator(".animate-pulse:not(.bg-emerald-500)")).toHaveCount(0, { timeout: 15_000 });
      for (const text of await notBangla(page, written)) found.push(`${path}: ${text}`);
    }
  };
  const v = await visitor.newPage();
  await Promise.all([
    visit(w.page, "(worker)"),
    visit(b.page, "(buyer)").then(() => visit(b.page, "(public)")),
    visit(a.page, "(admin)").then(() => visit(a.page, "(admin-mfa)")),
    visit(v, "(public)").then(() => visit(v, "(auth)")),
  ]);
  expect(found).toEqual([]);

  await Promise.all([a.context.close(), b.context.close(), w.context.close(), visitor.close()]);
});
