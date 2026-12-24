import { notBangla, writtenByPeople } from "./bangla";
import { expect, test } from "./fixtures";
import { adminSignedIn, createTask, notificationsOf, register, signedIn, unique, userDoc } from "./helpers";

const BASE_URL = process.env.E2E_BASE_URL ?? "http://localhost:3100";

/**
 * A blocked task used to vanish without a word, and its buyer could not get the coins back. Now the admin gives a
 * reason, the buyer reads it, and deleting the task returns the coins. After that nobody is offered a change any more.
 */
test("an admin blocks a task with a reason, and its buyer is told and gets the coins back", async ({ browser, request }) => {
  const buyer = await register(request, "buyer");
  const b = await signedIn(browser, buyer);
  const title = unique("Tell us your password");
  await createTask(b.page, { title, requiredWorkers: 3, payableAmount: 5 });
  const coins = async () => (await userDoc(buyer.email))!.coins as number;
  const before = await coins();

  const a = await adminSignedIn(browser, request);
  await a.page.goto("/admin/tasks");
  const card = a.page.getByText(title).locator("xpath=ancestor::div[.//button][1]");
  await card.getByRole("button", { name: "Block", exact: true }).click();
  const reason = a.page.getByLabel("Reason (the buyer will see it)");
  await reason.fill("no");
  await a.page.getByRole("button", { name: "Yes, block" }).click();
  await expect(a.page.getByText("Write at least 5 characters")).toBeVisible();
  await reason.fill("Nobody may ask workers for a password");
  await a.page.getByRole("button", { name: "Yes, block" }).click();
  await expect(card.getByRole("button", { name: "Unblock" })).toBeVisible();

  await expect.poll(async () => (await notificationsOf(b.page)).map((n) => n.message).join("\n"), { timeout: 20_000 }).toContain("Reason: Nobody may ask workers for a password. You can edit it");
  await b.page.goto("/buyer/tasks");
  const row = b.page.getByRole("row").filter({ hasText: title });
  await expect(row.getByText("Blocked")).toBeVisible();
  await expect(row.getByRole("link", { name: "Edit" })).toBeVisible();
  await row.getByRole("button", { name: "Delete" }).click();
  await b.page.getByRole("button", { name: "Yes, delete" }).click();
  await expect.poll(coins).toBe(before + 15);
  await b.page.reload();
  await expect(row.getByText("Archived")).toBeVisible();
  await expect(row.getByRole("button", { name: "Delete" })).toHaveCount(0);
  await expect(row.getByRole("link", { name: "Edit" })).toHaveCount(0);

  await a.page.reload();
  await expect(card.getByRole("button", { name: "Details" })).toBeVisible();
  await expect(card.getByRole("button")).toHaveCount(1); // no Block, Unblock or Archive
  await Promise.all([a.context.close(), b.context.close()]);
});

/** The server checks the file and used to answer in English, on a page that was Bangla otherwise. */
test("the mistakes in a CSV file are explained in Bangla", async ({ browser, request }) => {
  const buyer = await register(request, "buyer");
  const { context, page } = await signedIn(browser, buyer);
  await context.addCookies([{ name: "NEXT_LOCALE", value: "bn", url: BASE_URL }]);
  await page.goto("/buyer/tasks/bulk");
  const upload = (lines: string[]) => page.getByLabel("CSV ফাইল").setInputFiles({ name: "tasks.csv", mimeType: "text/csv", buffer: Buffer.from(lines.join("\n")) });
  const row = (title: string, coins: string, workers: string, day: string) => `${title},পেজটি খুলুন এবং যা দেখলেন তা কয়েকটি বাক্যে লিখুন।,একটি স্ক্রিনশট পাঠান।,${coins},${workers},${day}`;
  const header = "title,details,submissionInfo,payableAmount,requiredWorkers,completionDate";
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Dhaka" });

  await upload(["title,size", "একটি টাস্ক,বড়"]);
  await expect(page.getByText("এই কলামগুলো নেই: details, submissionInfo, payableAmount, requiredWorkers, completionDate")).toBeVisible();
  await expect(page.getByText("এই কলামগুলো অচেনা: size")).toBeVisible();
  expect(await notBangla(page, await writtenByPeople())).toEqual([]);

  await upload([header, row("ওয়েব পেজ দেখুন", "৫", "২", today), row("ছবি", "", "দুই", "2001-01-01")]);
  await expect(page.getByText("২টি সারি, ১টিতে ভুল আছে।")).toBeVisible();
  const problems = page.getByRole("row").last();
  for (const text of ["title: শিরোনাম কমপক্ষে ৫ অক্ষরের হতে হবে", "payableAmount: কত কয়েন দেবেন তা সংখ্যায় লিখুন", "requiredWorkers: কতজন কর্মী লাগবে তা সংখ্যায় লিখুন", "completionDate: এই দিনটি চলে গেছে। আজকের বা পরের কোনো দিন বেছে নিন।"]) {
    await expect(problems).toContainText(text);
  }
  expect(await notBangla(page, await writtenByPeople())).toEqual([]);

  // Today counts as a deadline, and Bangla digits as numbers.
  await upload([header, row("ওয়েব পেজ দেখুন", "৫", "২", today)]);
  await page.getByRole("button", { name: "১০ কয়েনে ১টি টাস্ক পোস্ট করুন" }).click();
  await expect(page.getByText("১০ কয়েনে ১টি টাস্ক পোস্ট হয়েছে")).toBeVisible();
  await page.waitForURL(/\/buyer\/tasks$/);
  await expect(page.getByRole("link", { name: "ওয়েব পেজ দেখুন" })).toBeVisible();
  await context.close();
});
