import { expect, test } from "./fixtures";
import { approveWorker, db, register, signedIn, signedInAs, userDoc } from "./helpers";
import type { Page } from "@playwright/test";

/** How often the server reads this account by its ID to make one page. The request loads the page alone, no script runs. */
async function readsFor(page: Page, email: string, path: string): Promise<number> {
  const mongo = await db();
  const id = (await userDoc(email))!._id;
  await mongo.command({ profile: 2 });
  try {
    const since = new Date();
    const res = await page.request.get(path, { maxRedirects: 0 });
    expect(res.status(), path).toBe(200);
    return await mongo.collection("system.profile").countDocuments({ ts: { $gte: since }, ns: `${mongo.databaseName}.users`, "command.filter._id": id });
  } finally {
    await mongo.command({ profile: 0 });
  }
}

/**
 * Every check of the session reads the account from the database, so that a ban or a new role counts at once. The
 * layout, the page and its parts all ask who is signed in; without React's `cache` around `auth()` each one reads again,
 * one after the other. Two reads are right: the proxy decides who may open the address, then the page is made.
 */
test("one page view reads the signed-in account once in the proxy and once for the whole page", async ({ browser, playwright, baseURL }) => {
  const request = await playwright.request.newContext({ baseURL });
  const workerUser = await register(request, "worker", "once-w");
  await approveWorker(workerUser.email);
  const buyerUser = await register(request, "buyer", "once-b");
  await request.dispose();
  const worker = await signedIn(browser, workerUser);
  const buyer = await signedIn(browser, buyerUser);
  const admin = await signedInAs(browser, "admin");
  for (const [page, email, path] of [
    [worker.page, workerUser.email, "/worker/withdrawals"],
    [buyer.page, buyerUser.email, "/buyer/tasks"],
    [admin.page, admin.user.email, "/admin/dashboard"],
  ] as const) {
    // Ends the open page's own requests and its live connection.
    await page.goto("about:blank");
    // Something else may read the same account at the same moment, which only adds to the count.
    const reads = [await readsFor(page, email, path), await readsFor(page, email, path)];
    expect(Math.min(...reads), path).toBe(2);
  }
  for (const { context } of [worker, buyer, admin]) await context.close();
});
