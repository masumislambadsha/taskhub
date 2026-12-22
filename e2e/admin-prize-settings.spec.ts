import { expect, test } from "./fixtures";
import { adminSignedIn, db } from "./helpers";

/**
 * The weekly leaderboard prize card on /admin/settings: prizes start off, a bad list is refused with its field marked,
 * a good change (with a reason and a two-factor step-up made stale first) is saved and audited, and reset goes back to off.
 * The payout itself is covered by the unit tests (it runs in the worker); this checks the screen and the API behind it.
 */
test("an admin turns the weekly prizes on, with a reason, and back to the defaults", async ({ browser, request }) => {
  const a = await adminSignedIn(browser, request);
  await a.page.goto("/admin/settings");
  await expect(a.page.getByTestId("prize-settings")).toBeVisible();
  await expect(a.page.getByTestId("prize-state")).toContainText("Prizes are off");
  await expect(a.page.getByTestId("prize-list")).toHaveValue("50, 30, 20");

  // A list where a lower place wins more is refused by the server, and the field is marked.
  await a.page.getByTestId("prize-list").fill("20, 40");
  await a.page.getByTestId("prize-reason").fill("Trying a bad list");
  await a.page.getByTestId("prize-save").click();
  await expect(a.page.getByTestId("error-prize-prizes")).toBeVisible();
  expect(await (await db()).collection("app_settings").countDocuments({ value: { $ne: {} } })).toBe(0); // a reset keeps the document (empty) so the version never goes back

  // A good change, asking for a code because the step-up is stale.
  await a.page.getByTestId("prize-list").fill("40, 25");
  await a.page.getByTestId("prize-enabled").check();
  await (await db()).collection("mfa_sessions").updateMany({}, { $set: { stepUpAt: new Date(Date.now() - 3_600_000) } });
  await a.page.getByTestId("prize-save").click();
  await expect(a.page.getByRole("dialog")).toContainText("Confirm it's you");
  await a.page.locator(".swal2-input").fill(await a.authenticator.next());
  await a.page.locator(".swal2-confirm").click();
  await expect(a.page.getByText("Prize settings saved")).toBeVisible();
  await expect(a.page.getByTestId("prize-state")).toContainText("Prizes are on");
  await a.page.reload();
  await expect(a.page.getByTestId("prize-list")).toHaveValue("40, 25");
  await expect(a.page.getByTestId("prize-enabled")).toBeChecked();
  expect(JSON.stringify(await (await a.page.request.get("/api/v1/admin/audit?action=settings.weeklyPrizes.update")).json())).toContain("weeklyPrizes");

  // Bangla.
  await a.context.addCookies([{ name: "NEXT_LOCALE", value: "bn", url: process.env.E2E_BASE_URL ?? "http://localhost:3100" }]);
  await a.page.goto("/admin/settings");
  await expect(a.page.getByRole("heading", { name: "সাপ্তাহিক লিডারবোর্ড পুরস্কার" })).toBeVisible();
  await a.context.addCookies([{ name: "NEXT_LOCALE", value: "en", url: process.env.E2E_BASE_URL ?? "http://localhost:3100" }]);

  // Reset: the saved document goes and the prizes are off again.
  await a.page.goto("/admin/settings");
  await a.page.getByTestId("prize-reason").fill("Pausing the prizes");
  await a.page.getByTestId("prize-reset").click();
  await expect(a.page.getByText("Prize settings reset to the defaults")).toBeVisible();
  await expect(a.page.getByTestId("prize-state")).toContainText("Prizes are off");
  expect(await (await db()).collection("app_settings").countDocuments({ value: { $ne: {} } })).toBe(0); // a reset keeps the document (empty) so the version never goes back
  expect(JSON.stringify(await (await a.page.request.get("/api/v1/admin/audit?action=settings.weeklyPrizes.reset")).json())).toContain("Pausing the prizes");
  await a.context.close();
});
