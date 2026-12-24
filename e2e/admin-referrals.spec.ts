import { randomBytes } from "node:crypto";
import { expect, test } from "./fixtures";
import { notBangla, writtenByPeople } from "./bangla";
import { adminSignedIn, db, PASSWORD, register, signedIn, unique, userDoc } from "./helpers";

/**
 * The referral programme from end to end: a friend signs up with the link on a worker's dashboard, and the admin's
 * page shows who invited whom, what is still missing for the reward, and why a reward was blocked.
 */
test("a friend signs up with an invitation link, and the admin sees what became of it", async ({ browser, request }) => {
  const inviter = await register(request, "worker", "inviter");
  const w = await signedIn(browser, inviter);
  const card = w.page.getByRole("region", { name: "Invite friends" });
  const link = new URL(await card.locator("code").innerText());

  // The friend sits at another computer, in another network.
  const id = unique("friend");
  const friend = { name: `E2E ${id}`, email: `${id}@e2e.test` };
  const context = await browser.newContext({ extraHTTPHeaders: { "x-real-ip": `10.${randomBytes(1)[0]}.${randomBytes(1)[0]}.7` } });
  const page = await context.newPage();
  await page.goto(link.pathname + link.search);
  await page.getByRole("button", { name: /Worker/ }).first().click();
  await page.getByPlaceholder("Your name").fill(friend.name);
  await page.getByPlaceholder("you@example.com").fill(friend.email);
  await page.getByPlaceholder("Min 6 characters").fill(PASSWORD);
  await page.getByPlaceholder("Repeat password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create Account" }).click();
  await page.waitForURL(/\/worker\//, { timeout: 60_000 });

  await w.page.reload();
  await expect(card.locator("dl > div").first()).toHaveText(/Invited\s*1/);

  const a = await adminSignedIn(browser, request);
  await a.page.getByRole("link", { name: "Referrals" }).click();
  await expect(a.page.getByRole("heading", { name: "Referrals", level: 1 })).toBeVisible();
  const row = a.page.getByTestId("referral").filter({ hasText: friend.name });
  await expect(row).toContainText(`${inviter.name} invited ${friend.name}`);
  await expect(row).toContainText("Waits for 5 approved submissions");
  await expect(row).toContainText("Pending");

  // As the background job writes it when both accounts used one device.
  await (await db()).collection("referrals").updateOne({ referredId: (await userDoc(friend.email))!._id }, { $set: { status: "blocked", blockReason: "shared_device" } });
  await a.page.reload();
  // The entry stands far down the menu; the menu moves so that it shows.
  await expect(a.page.getByRole("link", { name: "Referrals" })).toHaveAttribute("aria-current", "page");
  await expect(a.page.getByRole("link", { name: "Referrals" })).toBeInViewport({ ratio: 1 });
  const filter = a.page.getByLabel("Show");
  await filter.selectOption("blocked");
  await expect(row).toContainText("Both accounts used the same device");
  await expect(a.page.getByRole("listitem").filter({ hasText: /^Both accounts used the same device\s*[1-9]/ })).toBeVisible();
  await filter.selectOption("paid");
  await expect(row).toHaveCount(0);
  await filter.selectOption("");
  await expect(row).toBeVisible();

  await a.page.getByRole("button", { name: "বাংলা" }).click();
  await expect(a.page.getByRole("heading", { name: "রেফারেল", level: 1 })).toBeVisible();
  await expect(row).toContainText("দুটি অ্যাকাউন্ট একই ডিভাইস ব্যবহার করেছে");
  expect(await notBangla(a.page, await writtenByPeople())).toEqual([]);

  // A name leads to that person's coins.
  await row.getByRole("link", { name: friend.name }).click();
  await expect(a.page.getByRole("heading", { name: `লেনদেন: ${friend.name}` })).toBeVisible();
});
