import { expect, test, type Page } from "@playwright/test";
import { getConversationId } from "../src/lib/conversation";
import { register, signedIn, unique, userDoc } from "./helpers";

// The page renders a desktop and a mobile copy of the chat; only one is visible at a time.
const box = (page: Page) => page.getByPlaceholder(/^Message /).filter({ visible: true });
const seen = (page: Page, text: string | RegExp) => page.getByText(text).filter({ visible: true }).first();

/** Chat between two browsers: delivery ticks, presence and read receipts (roadmap 2.4). */
test("chat shows presence, delivered and read ticks between two browsers", async ({ browser, request }) => {
  const buyer = await register(request, "buyer");
  const worker = await register(request, "worker");
  const b = await signedIn(browser, buyer);

  // A task by the buyer is what makes the conversation legitimate.
  const created = await b.page.request.post("/api/v1/tasks", {
    data: {
      title: unique("Chat task"),
      details: "Anything here is fine for the chat test, long enough to pass.",
      category: "Other",
      requiredWorkers: 1,
      payableAmount: 5,
      completionDate: new Date(Date.now() + 7 * 86400000).toISOString(),
      submissionInfo: "A screenshot please.",
    },
    headers: { "idempotency-key": unique("task") },
  });
  expect(created.status(), await created.text()).toBe(201);
  const task = await created.json();
  const buyerId = String((await userDoc(buyer.email))!._id);
  const workerId = String((await userDoc(worker.email))!._id);
  const conv = getConversationId(task._id, workerId, buyerId);

  const w = await signedIn(browser, worker);
  const q = (otherId: string, otherName: string) => `?conv=${conv}&taskId=${task._id}&otherId=${otherId}&otherName=${encodeURIComponent(otherName)}`;

  // The worker opens the chat and sends a message while the buyer is not looking at it.
  await w.page.goto(`/worker/messages${q(buyerId, buyer.name)}`);
  const text = unique("hello from the worker");
  await box(w.page).fill(text);
  await w.page.keyboard.press("Enter");
  await expect(seen(w.page, text)).toBeVisible();

  // The call buttons are always there so people can find them; they only work while the other person is online
  // (the buyer is signed in on their dashboard here, so they count as online even before opening this chat).
  const voice = w.page.getByRole("button", { name: "Voice call" });
  const video = w.page.getByRole("button", { name: "Video call" });
  await expect(voice).toBeVisible();
  await expect(video).toBeVisible();

  // The buyer opens it: sees the message, and the worker sees the buyer online.
  await b.page.goto(`/buyer/messages${q(workerId, worker.name)}`);
  await expect(seen(b.page, text)).toBeVisible();
  await expect(seen(w.page, "Online")).toBeVisible();
  await expect(voice).toBeEnabled();
  await expect(video).toBeEnabled();

  // The buyer's tab is open and visible, so the message is read and the worker's tick turns to two.
  await expect(w.page.locator("[aria-label=Read]").filter({ visible: true }).first()).toBeVisible();

  // The buyer replies; the worker sees it live without reloading.
  const reply = unique("reply from the buyer");
  await box(b.page).fill(reply);
  await b.page.keyboard.press("Enter");
  await expect(seen(w.page, reply)).toBeVisible();

  // When the buyer closes the tab, the worker sees them go offline with a last-seen time (after a short delay).
  await b.context.close();
  await expect(seen(w.page, /Last seen/)).toBeVisible({ timeout: 40_000 });
  await expect(voice).toBeDisabled();
  await w.context.close();
});
