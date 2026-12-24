import { expect, test } from "./fixtures";
import { adminSignedIn, db, register, signedIn } from "./helpers";

/**
 * The admin "Limits and levels" screen: change the daily earning cap and a withdrawal limit, with a reason and a
 * two-factor step-up (the step-up is made stale first, so the prompt really appears); the worker's own earning
 * limit follows at once; the change is in the audit log; a bad value is refused with its field marked; and
 * resetting goes back to the defaults. The page is also checked in Bangla. Leaves the settings as it found them.
 */
test("an admin changes the earning caps and withdrawal limits, and the platform follows", async ({ browser, request }) => {
  const a = await adminSignedIn(browser, request);
  const worker = await register(request, "worker");
  const w = await signedIn(browser, worker);

  await a.page.goto("/admin/settings");
  await expect(a.page.getByRole("heading", { name: "Limits and levels" })).toBeVisible();
  await expect(a.page.getByTestId("settings-source")).toContainText("Nothing saved");
  await expect(a.page.getByTestId("cap-0")).toHaveValue("100");
  await expect(a.page.getByTestId("withdrawal-daily")).toHaveValue("2000");
  await expect(a.page.getByTestId("min-1")).toHaveValue("35");
  await expect(a.page.getByTestId("settings-save")).toBeDisabled();

  // A value the server refuses: a higher level with a lower cap. The field is marked and nothing is saved.
  await a.page.getByTestId("cap-1").fill("50");
  await a.page.getByTestId("settings-reason").fill("Trying a bad value");
  await a.page.getByTestId("settings-save").click();
  await expect(a.page.getByTestId("error-dailyEarningCaps")).toBeVisible();
  expect(await (await db()).collection("app_settings").countDocuments({ value: { $ne: {} } })).toBe(0); // a reset keeps the document (empty) so the version never goes back

  // A good change. The step-up is made stale first, so saving asks for a code (the prompt repeats the save after it).
  await a.page.getByTestId("cap-1").fill("300");
  await a.page.getByTestId("cap-0").fill("250");
  await a.page.getByTestId("withdrawal-daily").fill("2500");
  await a.page.getByTestId("settings-reason").fill("Raise the new-worker cap for launch week");
  await (await db()).collection("mfa_sessions").updateMany({}, { $set: { stepUpAt: new Date(Date.now() - 3_600_000) } });
  await a.page.getByTestId("settings-save").click();
  await expect(a.page.getByRole("dialog")).toContainText("Confirm it's you");
  await a.page.locator(".swal2-input").fill(await a.authenticator.next());
  await a.page.locator(".swal2-confirm").click();
  await expect(a.page.getByText("Settings saved")).toBeVisible();
  await expect(a.page.getByTestId("settings-source")).toContainText("Saved settings in force");

  // It is stored, audit-logged with the reason, and what the worker sees follows at once.
  await a.page.reload();
  await expect(a.page.getByTestId("cap-0")).toHaveValue("250");
  await expect(a.page.getByTestId("withdrawal-daily")).toHaveValue("2500");
  const audit = await (await a.page.request.get("/api/v1/admin/audit?action=settings.economy.update")).json();
  const entry = JSON.stringify(audit);
  expect(entry).toContain("settings.economy.update");
  expect(entry).toContain("Raise the new-worker cap for launch week");
  const limits = await (await w.page.request.get("/api/v1/user/earning-limits")).json();
  expect(limits.cap).toBe(250);

  // The same screen in Bangla.
  await a.context.addCookies([{ name: "NEXT_LOCALE", value: "bn", url: process.env.E2E_BASE_URL ?? "http://localhost:3100" }]);
  await a.page.goto("/admin/settings");
  await expect(a.page.getByRole("heading", { name: "সীমা ও লেভেল" })).toBeVisible();
  await a.context.addCookies([{ name: "NEXT_LOCALE", value: "en", url: process.env.E2E_BASE_URL ?? "http://localhost:3100" }]);

  // Reset goes back to the defaults and is audited too.
  await a.page.goto("/admin/settings");
  await a.page.getByTestId("settings-reason").fill("Launch week is over");
  await a.page.getByTestId("settings-reset").click();
  await expect(a.page.getByText("Settings reset to the defaults")).toBeVisible();
  await expect(a.page.getByTestId("cap-0")).toHaveValue("100");
  expect(await (await db()).collection("app_settings").countDocuments({ value: { $ne: {} } })).toBe(0); // a reset keeps the document (empty) so the version never goes back
  expect((await (await w.page.request.get("/api/v1/user/earning-limits")).json()).cap).toBe(100);
  expect(JSON.stringify(await (await a.page.request.get("/api/v1/admin/audit?action=settings.economy.reset")).json())).toContain("Launch week is over");

  // A worker never gets the screen or the API.
  expect((await w.page.request.get("/api/v1/admin/settings")).status()).toBe(401);

  await a.context.close();
  await w.context.close();
});
