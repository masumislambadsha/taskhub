import { expect, test } from "./fixtures";
import { adminSignedIn, db } from "./helpers";

/** A passkey in place of the six digits (roadmap 1.6). Chrome's virtual authenticator stands in for the fingerprint reader. */
test("an admin adds a passkey, signs in with it, and uses it for a step-up", async ({ browser, request }) => {
  const a = await adminSignedIn(browser, request);
  const cdp = await a.context.newCDPSession(a.page);
  await cdp.send("WebAuthn.enable");
  await cdp.send("WebAuthn.addVirtualAuthenticator", {
    options: { protocol: "ctap2", transport: "internal", hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true },
  });
  const sessions = (await db()).collection("mfa_sessions");
  const userId = String((await (await db()).collection("users").findOne({ email: a.admin.email }))!._id);

  await a.page.goto("/admin/profile");
  await a.page.getByLabel("Name for this device").fill("Test phone");
  await a.page.getByRole("button", { name: "Add a passkey" }).click();
  await expect(a.page.getByRole("listitem").filter({ hasText: "Test phone" })).toBeVisible();

  // A login that has not proved two-factor: the passkey is enough.
  await sessions.deleteMany({ userId });
  await a.page.goto("/admin/security");
  await a.page.getByRole("button", { name: "Use a passkey" }).click();
  await expect(a.page).toHaveURL(/\/admin\/dashboard/);

  // A step-up that has run out: the prompt offers the passkey too.
  await sessions.updateMany({ userId }, { $set: { stepUpAt: new Date(0) } });
  await a.page.goto("/admin/profile");
  await a.page.getByRole("button", { name: "Remove" }).click();
  await a.page.getByRole("dialog").getByRole("button", { name: "Use a passkey" }).click();
  await expect(a.page.getByText("No passkey added yet.")).toBeVisible();
  await a.context.close();
});
