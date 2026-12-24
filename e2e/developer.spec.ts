import { expect, test } from "./fixtures";
import { db, register, signedIn, userDoc } from "./helpers";

test("a buyer makes a key on the screen, a program works with it, and it ends when it is revoked", async ({ browser, request }) => {
  const buyer = await register(request, "buyer");
  const { page } = await signedIn(browser, buyer);
  await page.getByRole("link", { name: "API and Webhooks" }).click();
  await expect(page.getByRole("heading", { name: "API and webhooks" })).toBeVisible();
  await expect(page.getByText("You have no keys yet.")).toBeVisible();

  // Only reading is ticked, so nobody hands out the right to spend coins by accident.
  const scopes = page.getByRole("group", { name: "This key may" }).getByRole("checkbox");
  expect(await scopes.evaluateAll((all) => all.filter((c) => (c as HTMLInputElement).checked).map((c) => (c as HTMLInputElement).value))).toEqual(["tasks:read", "submissions:read"]);
  await page.getByLabel("Name").fill("My website");
  await page.getByRole("button", { name: "Make a key" }).click();

  await expect(page.getByRole("heading", { name: "Your new key" })).toBeFocused();
  const key = await page.locator("pre").first().innerText();
  expect(key).toMatch(/^th_live_[0-9a-f]{64}$/);
  // The example can be pasted as it is.
  await expect(page.locator("pre").nth(1)).toHaveText(new RegExp(`^curl http://[^ ]+/api/v1/external/tasks -H "Authorization: Bearer ${key}"$`));
  await expect(page.locator("pre").nth(2)).toContainText(`/api/mcp --header "Authorization: Bearer ${key}"`);
  const ask = () => request.get("/api/v1/external/tasks", { headers: { authorization: `Bearer ${key}` } });
  expect((await ask()).status()).toBe(200);

  // A second key takes its place, and the page goes to it again.
  await page.getByLabel("Name").fill("My phone");
  await page.getByRole("button", { name: "Make a key" }).click();
  await expect(page.locator("pre").first()).not.toHaveText(key);
  await expect(page.getByRole("heading", { name: "Your new key" })).toBeFocused();
  await page.getByRole("button", { name: "I have saved it" }).click();
  await expect(page.locator("pre")).toHaveCount(0);

  // The key itself never comes back, only its first characters.
  await page.reload();
  await expect(page.getByText(`${key.slice(0, 12)}…`)).toBeVisible();
  await expect(page.getByText(/last used/)).toBeVisible();
  expect(await page.content()).not.toContain(key);

  await page.getByRole("button", { name: "Revoke the key My website" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Revoke" }).click();
  await expect(page.getByRole("button", { name: "Revoke the key My website" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Revoke the key My phone" })).toBeVisible();
  await expect(page.getByText("Revoked keys (1)")).toBeVisible();
  expect((await ask()).status()).toBe(401);
});

test("a buyer adds a webhook, tests it, sends a message again and removes it", async ({ browser, request }) => {
  const buyer = await register(request, "buyer");
  const { page } = await signedIn(browser, buyer);
  await page.goto("/buyer/developer");
  await expect(page.getByText("You have no webhooks yet.")).toBeVisible();
  await expect(page.getByText("Nothing has been sent yet.")).toBeVisible();

  const add = async (url: string) => {
    await page.getByLabel("Address of your server").fill(url);
    await page.getByRole("button", { name: "Add webhook" }).click();
  };
  await add("https://10.0.0.5/hook");
  await expect(page.getByText("That address cannot be used. It must be one that can be reached from the internet.")).toBeVisible();
  await add("http://example.com/hook");
  await expect(page.getByText("The address must start with https://.")).toBeVisible();

  await add("https://1.1.1.1/hook");
  await expect(page.getByRole("heading", { name: "The signing secret of your webhook" })).toBeFocused();
  await expect(page.locator("pre")).toHaveText(/^whsec_[0-9a-f]{48}$/);
  await page.getByRole("button", { name: "I have saved it" }).click();
  await expect(page.getByText("New submission · Submission approved · Submission rejected · Task completed")).toBeVisible();

  // Nothing is sent to that address: from here on it is one of our own machine, which the server refuses to call.
  await (await db()).collection("webhook_endpoints").updateOne({ userId: (await userDoc(buyer.email))!._id }, { $set: { url: "https://127.0.0.1/hook" } });
  await page.reload();
  await page.getByRole("button", { name: "Send a test to https://127.0.0.1/hook" }).click();
  await expect(page.getByRole("status").getByText("It did not arrive: no answer from your server.")).toBeVisible();
  const message = page.getByRole("listitem").filter({ hasText: "Not arrived" });
  await expect(message).toContainText("Test");
  await expect(message).toContainText("1 try");
  await message.getByRole("button", { name: /^Send again: Test/ }).click();
  await expect(message).toContainText("2 tries");

  await page.getByRole("button", { name: "Remove https://127.0.0.1/hook" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Remove" }).click();
  await expect(page.getByText("You have no webhooks yet.")).toBeVisible();
  await expect(message).toContainText("To a webhook that was removed");
  await expect(message.getByRole("button")).toHaveCount(0);
});
