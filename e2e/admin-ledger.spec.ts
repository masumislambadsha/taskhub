import { expect, test } from "./fixtures";
import { adminSignedIn, createTask, db, notificationsOf, register, signedIn, signedInAs, unique, userDoc } from "./helpers";

/**
 * The admin finds a user by email address, corrects their balance (with a fresh two-factor code and a reason), and the
 * user reads why. The movements stand in the journal, in the user's own list, and nowhere twice.
 */
test("an admin corrects a user's balance on the ledger page, and the user reads the reason", async ({ browser, request }) => {
  const a = await adminSignedIn(browser, request);
  const worker = await register(request, "worker");
  const w = await signedIn(browser, worker);
  const id = String((await userDoc(worker.email))!._id);
  const database = await db();

  await a.page.goto("/admin/ledger");
  await expect(a.page.getByRole("heading", { name: "Coin Ledger" })).toBeVisible();
  await expect(a.page.getByRole("rowheader", { name: "Coins of all users" })).toBeVisible();

  // An address nobody uses, and something that is neither an address nor an ID.
  const who = a.page.getByLabel("Email address or user ID");
  const search = a.page.getByRole("button", { name: "Search", exact: true });
  await who.fill(`${unique("nobody")}@example.test`);
  await search.click();
  await expect(a.page.getByText("Nobody has an account with this email address.")).toBeVisible();
  await who.fill("rahim");
  await search.click();
  await expect(a.page.getByText("Enter the whole email address or the user ID.")).toBeVisible();

  await who.fill(worker.email.toUpperCase());
  await search.click();
  await expect(a.page).toHaveURL(new RegExp(`account=user%3A${id}`));
  await expect(a.page.getByRole("heading", { name: `Movements: ${worker.name}` })).toBeVisible();
  const balance = a.page.getByTestId("ledger-balance");
  const start = Number((await userDoc(worker.email))!.coins);
  await expect(balance).toHaveText(`${start} coins`);

  // The form explains what is missing instead of sending it.
  await a.page.getByRole("button", { name: "Change balance" }).click();
  const form = a.page.locator("form").filter({ has: a.page.getByRole("radio") });
  await form.getByRole("button", { name: "Add coins" }).click();
  await expect(form.getByText("Enter a whole number from 1 to 100,000.")).toBeVisible();
  await expect(form.getByText("Write a reason of at least 5 characters.")).toBeVisible();
  await form.getByRole("radio", { name: "Take coins away" }).check();
  await form.getByLabel("Coins", { exact: true }).fill(String(start + 1));
  await expect(form.getByText(`${worker.name} has only ${start} coins.`)).toBeVisible();
  await expect(form.getByRole("button", { name: "Take coins away" })).toBeVisible();

  // Bangla digits are fine. The change asks for the two-factor code when the last one is old.
  await database.collection("mfa_sessions").updateMany({}, { $set: { stepUpAt: new Date(Date.now() - 3_600_000) } });
  await form.getByRole("radio", { name: "Add coins" }).check();
  await form.getByLabel("Coins", { exact: true }).fill("৪০");
  await expect(form.getByText(`New balance: ${start + 40}`)).toBeVisible();
  await form.getByLabel("Reason").fill("Goodwill for a payment that came late");
  await form.getByRole("button", { name: "Add coins" }).click();
  await expect(a.page.getByRole("dialog")).toContainText(`Add 40 coins to the balance of ${worker.name}?`);
  await a.page.getByRole("button", { name: "Yes, change it" }).click();
  const code = a.page.locator(".swal2-input");
  await expect(code).toBeFocused();
  await code.fill(await a.authenticator.next());
  await a.page.locator(".swal2-confirm").click();
  await expect(a.page.getByText(`${worker.name} now has ${start + 40} coins`)).toBeVisible();
  await expect(balance).toHaveText(`${start + 40} coins`);

  const movement = a.page.getByTestId("ledger-movement").first();
  await expect(movement).toContainText("Goodwill for a payment that came late");
  await expect(movement).toContainText(`by ${a.admin.name}`);
  await expect(movement).toContainText("+40");
  await expect(movement).toContainText("-40");
  expect((await userDoc(worker.email))!.coins).toBe(start + 40);
  expect(await database.collection("ledger_transactions").countDocuments({ type: "admin_adjustment", "entries.accountId": `user:${id}` })).toBe(1);

  // The same movement from the other side, and the kinds to choose from.
  await movement.getByRole("link", { name: "Corrections by admins" }).click();
  await expect(a.page.getByRole("heading", { name: "Movements: Corrections by admins" })).toBeVisible();
  await expect(a.page.getByTestId("ledger-movement").first()).toContainText(worker.name);
  await a.page.getByLabel("Kind").selectOption({ label: "Coins purchased" });
  await search.click();
  await expect(a.page.getByText("No movements found")).toBeVisible();

  // The user: a notice with the reason, and the reason in the list of their own movements.
  expect((await notificationsOf(w.page)).map((x) => x.message)).toContain("An admin added 40 coins to your balance. Reason: Goodwill for a payment that came late");
  await w.page.goto("/worker/earnings");
  await expect(w.page.getByTestId("coin-movement").first()).toContainText("Reason: Goodwill for a payment that came late");
  await expect(w.page.getByTestId("coin-movement").first()).toContainText("+40");

  // From the list of users, the balance leads to the same place.
  await a.page.goto("/admin/users");
  const link = a.page.getByRole("link", { name: `${start + 40} coins, show the movements of ${worker.name}` });
  await expect(link).toHaveAttribute("href", `/admin/ledger?account=user%3A${id}`);
  await a.context.close();
  await w.context.close();
});

test("the dashboard warns while the last check of the books found a difference, and the demo admin can only look", async ({ browser, request }) => {
  const a = await adminSignedIn(browser, request);
  const runs = (await db()).collection("reconcile_runs");
  await expect(a.page.getByRole("heading", { level: 1 })).toBeVisible();
  // In the future, so that it stays the last check whatever else runs.
  const { insertedId } = await runs.insertOne({ checkedAt: new Date(Date.now() + 3_600_000), ok: false, mismatches: 2, counts: {}, sample: ["user:0123456789abcdef01234567"], ms: 5 });
  try {
    await a.page.reload();
    const warning = a.page.getByTestId("books-warning");
    await expect(warning).toBeVisible();
    await warning.click();
    await expect(a.page).toHaveURL(/\/admin\/ledger$/);
    await expect(a.page.getByText("No, 2 differences were found")).toBeVisible();
    await expect(a.page.getByRole("link", { name: "user:0123456789abcdef01234567" })).toBeVisible();
  } finally {
    await runs.deleteOne({ _id: insertedId });
  }

  // "Check now" stores a new check, and the page shows its result.
  const before = await runs.countDocuments();
  const answer = a.page.waitForResponse((r) => r.url().endsWith("/api/v1/admin/ledger/reconcile") && r.request().method() === "POST");
  await a.page.getByRole("button", { name: "Check now" }).click();
  const { ok } = await (await answer).json();
  expect(await runs.countDocuments()).toBe(before + 1);
  await expect(a.page.getByText(ok ? "Yes, every balance matches the movements" : /No, \d+ differences? (was|were) found/)).toBeVisible();
  await a.context.close();

  const visitor = await register(request, "buyer", "demo-admin");
  await (await db()).collection("users").updateOne({ email: visitor.email }, { $set: { role: "demo_admin" } });
  const { context, page } = await signedIn(browser, { ...visitor, role: "admin" });
  const worker = await register(request, "worker");
  await page.goto(`/admin/ledger?account=user:${(await userDoc(worker.email))!._id}`);
  await expect(page.getByRole("heading", { name: `Movements: ${worker.name}` })).toBeVisible();
  await expect(page.getByText(worker.email)).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Change balance" })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Check now" })).toBeDisabled();
  await context.close();
});

test("a user pages through all coin movements, and a task's title leads to the task", async ({ browser }) => {
  const b = await signedInAs(browser, "buyer");
  const id = String((await userDoc(b.user.email))!._id);
  const journal = (await db()).collection("ledger_transactions");
  const key = unique("old");
  // Old entries that add up to 0 for both accounts, so that the books still balance.
  await journal.insertMany(
    Array.from({ length: 30 }, (_, i) => ({
      type: "admin_adjustment",
      idempotencyKey: `${key}-${i}`,
      entries: [
        { accountId: `user:${id}`, amount: i % 2 ? 1 : -1 },
        { accountId: "system:adjustments", amount: i % 2 ? -1 : 1 },
      ],
      meta: { note: `Old correction ${i}` },
      createdBy: "e2e",
      createdAt: new Date(Date.UTC(2025, 0, 1, 0, i)),
    })),
  );
  try {
    const task = await createTask(b.page, { title: unique("Ledger task") });
    await b.page.goto("/buyer/coins");
    const rows = b.page.getByTestId("coin-movement");
    await expect(rows).toHaveCount(8);
    await expect(rows.first().getByRole("link", { name: task.title })).toHaveAttribute("href", `/buyer/tasks/${task._id}`);
    const more = b.page.getByRole("button", { name: "Show more" });
    await more.click();
    await expect(rows).toHaveCount(28);
    while (await more.isVisible()) {
      const count = await rows.count();
      await more.click();
      await expect.poll(() => rows.count()).toBeGreaterThan(count);
    }
    await expect(rows.last()).toContainText("Old correction 0");
    await expect(rows.last()).toContainText("Reason: Old correction 0");
  } finally {
    await journal.deleteMany({ idempotencyKey: { $regex: `^${key}-` } });
  }
  await b.context.close();
});
