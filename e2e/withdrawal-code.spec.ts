import { expect, test } from "./fixtures";
import { Authenticator, approveWorker, grantCoins, register, signedIn } from "./helpers";

/** A worker switches on a code for withdrawals (roadmap 1.6); then each request asks for it. */
test("a worker turns the code on and is asked for it when withdrawing", async ({ browser, request }) => {
  const worker = await register(request, "worker");
  await approveWorker(worker.email);
  await grantCoins(worker.email, 300);
  const { context, page } = await signedIn(browser, worker);

  await page.goto("/worker/settings");
  await page.getByRole("button", { name: "Turn on" }).click();
  const key = await page.locator("code").innerText();
  const app = new Authenticator(key, 0);
  await page.getByLabel("Code from the app").fill(await app.next());
  await page.getByRole("button", { name: "Confirm" }).click();
  await expect(page.getByText("Save these recovery codes")).toBeVisible();
  await expect(page.getByText("On. Each withdrawal asks for a code.")).toBeVisible();

  await page.goto("/worker/withdrawals");
  await page.locator("#withdraw-account").fill("01712345678");
  await page.locator("#request-withdrawal button[type=submit]").click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: /Yes/ }).click();
  await expect(dialog.getByText("Type the code")).toBeVisible();
  await dialog.getByRole("textbox").fill(await app.next());
  await dialog.getByRole("button", { name: /Yes/ }).click();
  await expect(page.getByText("Awaiting Confirmation")).toBeVisible();
  await context.close();
});
