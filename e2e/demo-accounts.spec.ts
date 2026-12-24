import bcrypt from "bcryptjs";
import { DEMO_ACCOUNTS } from "../src/lib/demo-accounts";
import { expect, test } from "./fixtures";
import { db } from "./helpers";

/** The demo buttons on the login page open accounts that every visitor shares (src/lib/demo-accounts.ts). */
test.beforeAll(async () => {
  const users = (await db()).collection("users");
  for (const { role, email, password } of DEMO_ACCOUNTS.filter((a) => a.role !== "admin")) {
    const account = { name: `Demo ${role}`, role, coins: 1000, status: "active", workerStatus: "approved", emailVerifiedAt: new Date(), createdAt: new Date(), passwordHash: await bcrypt.hash(password, 4) };
    await users.updateOne({ email }, { $set: account }, { upsert: true });
  }
});

test("a visitor can look around as the demo worker, but not lock it or leave a phone number or an ID behind", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: "Worker", exact: true }).click();
  await page.waitForURL(/\/worker\/dashboard/, { timeout: 60_000 });

  const shared = page.getByText("its name, photo and password cannot be changed");
  await page.goto("/worker/settings");
  await expect(shared).toBeVisible();
  await expect(page.locator("input[type=password]")).toHaveCount(0);
  await page.goto("/worker/profile");
  await expect(shared).toBeVisible();
  await expect(page.getByRole("button", { name: "Edit Profile" })).toHaveCount(0);

  // The form stays on the page, so a visitor sees how it works, but it is switched off.
  const noDetails = page.getByText("it takes no personal details");
  await page.goto("/worker/withdrawals");
  await expect(noDetails).toBeVisible();
  await expect(page.locator("#withdraw-account")).toBeDisabled();
  await expect(page.locator("#request-withdrawal button[type=submit]")).toBeDisabled();

  // The demo worker is approved, so the form with the ID photo is closed. It must stay so if an admin takes that back.
  await (await db()).collection("users").updateOne({ email: "worker@taskhub.com" }, { $set: { workerStatus: "unverified" } });
  await page.goto("/worker/verification");
  await expect(noDetails).toBeVisible();
  await expect(page.locator("input[type=file]")).toHaveCount(2);
  for (const file of await page.locator("input[type=file]").all()) await expect(file).toBeDisabled();
});

test("the demo buyer keeps its name and photo", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: "Buyer", exact: true }).click();
  await page.waitForURL(/\/buyer\/dashboard/, { timeout: 60_000 });
  await page.goto("/buyer/profile");
  await expect(page.getByText("its name, photo and password cannot be changed")).toBeVisible();
  await expect(page.getByRole("button", { name: "Edit Profile" })).toHaveCount(0);
  // Keys and webhooks can be tried, with a word about who else sees them.
  await page.goto("/buyer/developer");
  await expect(page.getByText("Everybody shares this demo account")).toBeVisible();
  await expect(page.getByRole("button", { name: "Make a key" })).toBeEnabled();
});
