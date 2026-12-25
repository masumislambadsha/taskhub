import { randomBytes } from "node:crypto";
import { expect, test, type Page } from "./fixtures";
import { adminSignedIn, db, notificationsOf, PASSWORD, register, signedIn, unique, userDoc } from "./helpers";

/**
 * One person making several accounts in one browser (roadmap 3.2), through the real sign-up form:
 * the server gives the browser one device ID in an httpOnly cookie (page scripts cannot read it, and
 * signing out does not remove it), it stores that ID for each account, the third account is
 * flagged, and an admin looks at the group, warns it, and later suspends it.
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

test("accounts made in one browser share a device ID, the third is flagged, and an admin warns the group and then suspends it", async ({ browser, request }) => {
  // Each simulated person gets their own IP, as in the other specs; here all three accounts come from one browser.
  const ip = `10.${randomBytes(1)[0]}.${randomBytes(1)[0]}.${1 + (randomBytes(1)[0] % 250)}`;
  const context = await browser.newContext({ extraHTTPHeaders: { "x-real-ip": ip } });
  const page = await context.newPage();

  const people = [1, 2, 3].map((n) => {
    const id = unique(`linked${n}`);
    return { name: `Linked ${id}`, email: `${id}@e2e.test` };
  });
  const ids: unknown[] = [];
  const deviceCookie = async () => (await context.cookies()).find((c) => c.name === "th_device");
  let cookieValue: string | undefined;
  const sightings = async () => (await db()).collection("device_sightings").find({ userId: { $in: ids as never[] } }).toArray();
  const flags = async () => (await db()).collection("fraud_flags").countDocuments({ type: "shared_device", userId: { $in: ids as never[] } });

  for (const [i, person] of people.entries()) {
    await signUp(page, person.name, person.email);
    ids.push((await userDoc(person.email))!._id);
    // Signing out removes the session cookies and nothing else: the device cookie stays, so the next account has the same ID.
    await context.clearCookies({ name: /authjs|next-auth/ });
    const cookie = await deviceCookie();
    expect(cookie, "the device cookie survives sign-out").toBeTruthy();
    cookieValue ??= cookie!.value;
    expect(cookie!.value).toBe(cookieValue);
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

  // The ID is the server's cookie: httpOnly, SameSite=Lax, not visible to page scripts, not kept in local storage.
  const cookie = (await deviceCookie())!;
  expect(cookie.httpOnly).toBe(true);
  expect(cookie.sameSite).toBe("Lax");
  expect(cookie.secure).toBe(process.env.E2E_BUILD === "1");
  expect(cookie.expires).toBeGreaterThan(Date.now() / 1000 + 300 * 24 * 3600);
  expect(rows[0].deviceId).toBe(cookie.value.split(".")[0]);
  expect(await page.evaluate(() => document.cookie)).not.toContain("th_device");
  expect(await page.evaluate(() => Object.keys(window.localStorage).join(","))).not.toContain("device");
  await expect.poll(flags).toBe(3); // with the third account, each pair of the three is flagged once

  // An admin looks at the accounts behind the flag. Escape closes the window and puts the keyboard back.
  const a = await adminSignedIn(browser, request);
  await a.page.goto("/admin/fraud");
  const row = a.page.getByRole("row").filter({ hasText: people[2].name }).first();
  const see = row.getByRole("button", { name: "See linked accounts" });
  const group = a.page.getByRole("dialog", { name: "Linked accounts" });
  await see.click();
  await expect(group.getByTestId("linked-account")).toHaveCount(3);
  for (const p of people) await expect(group).toContainText(p.email);
  await expect(group).toContainText("1 device was used by more than one of them");
  await a.page.keyboard.press("Escape");
  await expect(group).toHaveCount(0);
  await expect(see).toBeFocused();

  // The mild answer first: a warning. Nobody loses access, and the notice names no other account.
  await see.click();
  await group.getByRole("button", { name: "Send a warning" }).click();
  await expect(a.page.getByText("Warn 3 accounts?")).toBeVisible();
  await a.page.getByRole("button", { name: "Yes, warn" }).click();
  await expect(a.page.getByText("3 accounts warned")).toBeVisible();
  await expect(a.page.getByRole("row").filter({ hasText: people[2].name })).toHaveCount(0); // no longer open
  const w = await signedIn(browser, { ...people[0], role: "worker" });
  const notice = (await notificationsOf(w.page)).find((n) => n.message.includes("more than one account"));
  expect(notice?.actionRoute).toBe("/support");
  for (const p of people.slice(1)) expect(notice!.message).not.toContain(p.name);

  // It goes on, so the admin finds the group among the confirmed flags and suspends it.
  await a.page.getByRole("combobox", { name: "Show" }).selectOption({ label: "Confirmed" });
  await see.click();
  await expect(group.getByText(/^Warned /)).toHaveCount(3);
  await expect(group.getByRole("button", { name: "Send a warning" })).toHaveCount(0);
  await group.getByRole("button", { name: "Suspend and freeze withdrawals" }).click();
  await expect(a.page.getByText("Suspend 3 accounts?")).toBeVisible();
  await a.page.getByRole("button", { name: "Yes, suspend" }).click();
  await expect(a.page.getByText("3 accounts suspended, 0 withdrawals frozen")).toBeVisible();

  for (const p of people) expect((await userDoc(p.email))?.status).toBe("suspended");
  const adminUser = (await userDoc(a.admin.email))!;
  expect(adminUser.status).not.toBe("suspended");
  const audit = (await db()).collection("audit_logs");
  expect(await audit.countDocuments({ action: "user.suspend", targetId: { $in: ids.map(String) } })).toBe(3);
  for (const action of ["fraud_group.warn", "fraud_group.ban"]) expect(await audit.countDocuments({ action, actorId: String(adminUser._id) })).toBe(1);

  await w.context.close();
  await context.close();
  await a.context.close();
});

test("the server's device cookie wins over an x-device-id header, which only serves clients with no cookie", async ({ browser, request }) => {
  const ip = `10.${randomBytes(1)[0]}.${randomBytes(1)[0]}.${1 + (randomBytes(1)[0] % 250)}`;
  const context = await browser.newContext({ extraHTTPHeaders: { "x-real-ip": ip } });
  const page = await context.newPage();
  await page.goto("/register"); // the first visit gets the cookie
  const cookie = (await context.cookies()).find((c) => c.name === "th_device")!;
  expect(cookie).toBeTruthy();
  const cookieId = cookie.value.split(".")[0];

  // Two sign-ups from the browser's cookie jar, each with a different header: both are stored under the cookie's ID.
  const withCookie: string[] = [];
  for (const n of [1, 2]) {
    const email = `${unique(`cookiewins${n}`)}@e2e.test`;
    const res = await context.request.post("/api/v1/auth/register", {
      data: { name: `Cookie ${n}`, email, password: PASSWORD, confirmPassword: PASSWORD, role: "worker" },
      headers: { "x-device-id": `rotated-${unique("hdr")}` },
    });
    expect(res.status(), await res.text()).toBe(201);
    withCookie.push(email);
  }
  const database = await db();
  for (const email of withCookie) {
    const u = await userDoc(email);
    const rows = await database.collection("device_sightings").find({ userId: u!._id }).toArray();
    expect(rows.map((r) => r.deviceId)).toEqual([cookieId]);
  }

  // A client with no cookie (a mobile app, a script) is identified by its header, as before.
  const headerId = `mobile-${unique("dev")}`;
  const email = `${unique("headeronly")}@e2e.test`;
  const res = await request.post("/api/v1/auth/register", {
    data: { name: "Header Only", email, password: PASSWORD, confirmPassword: PASSWORD, role: "worker" },
    headers: { "x-device-id": headerId },
  });
  expect(res.status(), await res.text()).toBe(201);
  const rows = await database.collection("device_sightings").find({ userId: (await userDoc(email))!._id }).toArray();
  expect(rows.map((r) => r.deviceId)).toEqual([headerId]);
  await context.close();
});
