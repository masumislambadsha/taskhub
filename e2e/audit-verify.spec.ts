import { expect, test } from "./fixtures";
import { adminSignedIn, db } from "./helpers";

/** "Check for changes" on the audit log (roadmap 1.5). */
test("an admin sees that sealed days are intact, and then that one was changed", async ({ browser, request }) => {
  const admin = await adminSignedIn(browser, request);
  const logs = (await db()).collection("audit_logs");
  const digests = (await db()).collection("audit_digests");
  await digests.deleteMany({});
  await admin.page.goto("/admin/audit");
  await admin.page.getByRole("button", { name: "Check for changes" }).click();
  await expect(admin.page.getByText("No day has been sealed yet.")).toBeVisible();

  // A day far in the past, sealed as empty: then an entry appears in it.
  await digests.insertOne({ date: "2001-01-01", count: 0, digest: "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855", createdAt: new Date() });
  await admin.page.getByRole("button", { name: "Check for changes" }).click();
  await expect(admin.page.getByText("No changes. 1 day compared")).toBeVisible();
  const slipped = await logs.insertOne({ actorId: "x", actorRole: "admin", action: "user.suspend", targetType: "user", targetId: "y", createdAt: new Date("2001-01-01T06:00:00Z") });
  await admin.page.getByRole("button", { name: "Check for changes" }).click();
  await expect(admin.page.getByText("The log no longer matches what was sealed.")).toBeVisible();
  await expect(admin.page.getByText("(0 when sealed, 1 now)")).toBeVisible();
  await logs.deleteOne({ _id: slipped.insertedId });
  await digests.deleteMany({});
  await admin.context.close();
});
