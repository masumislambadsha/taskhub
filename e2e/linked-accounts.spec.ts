import { randomBytes } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { db, PASSWORD, register, signedIn, unique, userDoc } from "./helpers";

/**
 * One person making several accounts in one browser (roadmap 3.2), through the real sign-up form:
 * the browser keeps one device ID, the server stores it for each account, the third account is
 * flagged, and an admin bans the group from the fraud screen.
 */
async function signUp(page: Page, name: string, email: string): Promise<void> {
  await page.goto("/register");
  await page.getByRole("button", { name: /Worker/ }).first().click();
  await page.getByPlaceholder("Your name").fill(name);
  await page.getByPlaceholder("you@example.com").fill(email);
  await page.getByPlaceholder("Min 6 characters").fill(PASSWORD);
  await page.getByPlaceholder("Repeat password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create Account" }).click();
  await page.waitForURL(/\/worker\//, { timeout: 60_000 });
}

test("accounts made in one browser share a device ID, the third is flagged, and an admin bans the group", async ({ browser, request }) => {
  // Each simulated person gets their own IP, as in the other specs; here all three accounts come from one browser.
  const ip = `10.${randomBytes(1)[0]}.${randomBytes(1)[0]}.${1 + (randomBytes(1)[0] % 250)}`;
  const context = await browser.newContext({ extraHTTPHeaders: { "x-real-ip": ip } });
  const page = await context.newPage();

  const people = [1, 2, 3].map((n) => {
    const id = unique(`linked${n}`);
    return { name: `Linked ${id}`, email: `${id}@e2e.test` };
  });
  const ids: unknown[] = [];
  const sightings = async () => (await db()).collection("device_sightings").find({ userId: { $in: ids as never[] } }).toArray();
  const flags = async () => (await db()).collection("fraud_flags").countDocuments({ type: "shared_device", userId: { $in: ids as never[] } });

  for (const [i, person] of people.entries()) {
    await signUp(page, person.name, person.email);
    ids.push((await userDoc(person.email))!._id);
    // Signing out clears cookies; the device ID in localStorage restores its cookie on the next sign-up.
    await context.clearCookies();
    if (i === 1) {
      // Two accounts on one device are linked by the signal, but two alone are not flagged.
      const rows = await sightings();
      expect(rows).toHaveLength(2);
      expect(new Set(rows.map((r) => r.deviceId)).size).toBe(1);
      expect(await flags()).toBe(0);
    }
  }

  // Three accounts: one device ID, one (hashed) IP, kept as the browser sent them.
  const rows = await sightings();
  expect(rows).toHaveLength(3);
  expect(new Set(rows.map((r) => r.deviceId)).size).toBe(1);
  expect(new Set(rows.map((r) => r.ipHash)).size).toBe(1);
  expect(rows[0].ipHash).not.toContain(ip);
  expect(rows.every((r) => ["register", "login"].includes(r.context) && typeof r.userAgent === "string")).toBe(true);
  expect(rows[0].deviceId).toBe(await page.evaluate(() => window.localStorage.getItem("taskhub-device-id")));
  await expect.poll(flags).toBe(2); // the third account is flagged against each of the others

  // An admin bans the group from the fraud screen.
  const adminUser = await register(request, "worker", "linkedadmin");
  await (await db()).collection("users").updateOne({ email: adminUser.email }, { $set: { role: "admin" } });
  const admin = await signedIn(browser, { ...adminUser, role: "admin" as never });
  await admin.page.goto("/admin/fraud");
  const row = admin.page.locator("tr", { hasText: people[2].name }).first();
  await expect(row).toBeVisible();
  admin.page.once("dialog", (d) => d.accept());
  await row.getByRole("button", { name: "Ban group and freeze withdrawals" }).click();
  await expect(admin.page.getByText("3 accounts suspended, 0 withdrawals frozen")).toBeVisible();

  for (const p of people) expect((await userDoc(p.email))?.status).toBe("suspended");
  expect((await userDoc(adminUser.email))?.status).not.toBe("suspended");
  const audit = (await db()).collection("audit_logs");
  expect(await audit.countDocuments({ action: "user.suspend", targetId: { $in: ids.map(String) } })).toBe(3);
  expect(await audit.countDocuments({ action: "fraud_group.ban", actorId: String((await userDoc(adminUser.email))!._id) })).toBe(1);
  await expect(admin.page.locator("tr", { hasText: people[2].name })).toHaveCount(0); // the flags are confirmed, no longer open

  await context.close();
  await admin.context.close();
});
