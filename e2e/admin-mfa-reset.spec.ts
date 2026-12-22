import { expect, test } from "@playwright/test";
import { adminSignedIn, db, enrollMfa, makeAdmin, signedIn } from "./helpers";

/**
 * An admin lost their phone: another admin presses "Reset two-factor" on the Manage Users page. The credential is gone,
 * the lost admin's verified session is closed, and their next sign-in must set up two-factor again. Nobody gets the button
 * for their own row. (The API and the step-up rule are covered by unit tests; this checks the page.)
 */
test("an admin resets another admin's two-factor from the Manage Users page", async ({ browser, request }) => {
  const a = await adminSignedIn(browser, request);

  // The second admin enrols and is verified for this session.
  const lost = await makeAdmin(request);
  const l = await signedIn(browser, lost);
  await enrollMfa(l.page.request);
  await l.page.waitForLoadState("networkidle");
  const mfaCount = async () => (await db()).collection("mfa_credentials").countDocuments({ userId: String((await (await db()).collection("users").findOne({ email: lost.email }))!._id) });
  expect(await mfaCount()).toBe(1);

  await a.page.goto("/admin/users");
  // Newest accounts first: the second admin is on the first page. Their row has the button; the signed-in admin's own row does not.
  const row = a.page.getByTestId("user-row").filter({ hasText: lost.name });
  await expect(row).toBeVisible();
  await expect(a.page.getByTestId("user-row").filter({ hasText: a.admin.name }).getByTestId("reset-mfa")).toHaveCount(0);
  await row.getByTestId("reset-mfa").click();
  await a.page.locator(".swal2-confirm").click();
  await expect(a.page.getByText("Two-factor reset.")).toBeVisible();

  expect(await mfaCount()).toBe(0);
  // The button is gone because nothing is set up any more, and the lost admin's old session no longer passes the check.
  await expect(row.getByTestId("reset-mfa")).toHaveCount(0);
  expect((await l.page.request.get("/api/v1/withdrawals")).status()).toBe(403);
  const next = await signedIn(browser, lost);
  const status = await next.page.request.get("/api/v1/admin/mfa/status");
  expect(await status.json()).toMatchObject({ enrolled: false, verified: false });

  for (const c of [a, l, next]) await c.context.close();
});
