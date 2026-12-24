import { expect, test } from "./fixtures";
import { adminSignedIn, mailTo, notificationsOf, register, signedIn } from "./helpers";

/**
 * An admin answers a support ticket: the user gets the reply by email (read from the fake Resend that
 * run.ts starts) and sees it, with their own message, on the Support page. English and Bangla headings.
 */
test("a support reply is emailed and shown on the user's Support page", async ({ browser, request }) => {
  const worker = await register(request, "worker");
  const w = await signedIn(browser, worker);
  const made = await w.page.request.post("/api/v1/help/ticket", { data: { message: "My withdrawal looks stuck, please check.", conversation: [] } });
  expect(made.status(), await made.text()).toBe(201);
  const { ticketId } = await made.json();

  // Before any reply the page lists the request with the waiting note.
  await w.page.goto("/support");
  await expect(w.page.getByRole("heading", { name: "Your support requests" })).toBeVisible();
  await expect(w.page.getByText("My withdrawal looks stuck, please check.")).toBeVisible();
  await expect(w.page.getByText("No reply yet.")).toBeVisible();

  const a = await adminSignedIn(browser, request);
  const replied = await a.page.request.post(`/api/v1/admin/support/tickets/${ticketId}/reply`, { data: { message: "We released it. It is in your account now." } });
  expect(replied.status(), await replied.text()).toBe(200);

  const mail = await mailTo(worker.email, "support request");
  expect(mail.html).toContain("We released it. It is in your account now.");

  await w.page.reload();
  await expect(w.page.getByTestId("my-ticket-reply")).toContainText("We released it. It is in your account now.");

  // The reply is unread until the user opens the conversation; opening it clears the marker.
  await expect(w.page.getByTestId("my-ticket-unread")).toHaveText("1 new reply");
  await w.page.getByTestId("my-ticket-open").click();
  await expect(w.page).toHaveURL(new RegExp(`/support/tickets/${ticketId}$`));
  await expect(w.page.getByTestId("ticket-support-reply")).toContainText("We released it. It is in your account now.");
  await w.page.goto("/support");
  await expect(w.page.getByTestId("my-ticket")).toBeVisible();
  await expect(w.page.getByTestId("my-ticket-unread")).toHaveCount(0);

  // The user answers on the ticket page; the admin sees the follow-up and the "User replied" marker.
  await w.page.goto(`/support/tickets/${ticketId}`);
  await w.page.getByLabel("Write a reply").fill("Thank you, I can see the coins now.");
  await w.page.getByRole("button", { name: "Send reply" }).click();
  await expect(w.page.getByTestId("ticket-follow-up")).toContainText("Thank you, I can see the coins now.");
  await expect.poll(async () => (await notificationsOf(a.page)).map((n) => n.message).join("\n")).toContain("Thank you, I can see the coins now.");
  const adminView = await a.page.request.get(`/api/v1/admin/support/tickets/${ticketId}`);
  expect((await adminView.json()).ticket.followUps[0].message).toBe("Thank you, I can see the coins now.");
  await a.page.goto("/admin/support");
  await expect(a.page.getByTestId("admin-ticket-user-replied")).toBeVisible();

  // The same page in Bangla.
  await w.context.addCookies([{ name: "NEXT_LOCALE", value: "bn", url: process.env.E2E_BASE_URL ?? "http://localhost:3100" }]);
  await w.page.goto("/support");
  await expect(w.page.getByRole("heading", { name: "আপনার সাপোর্ট অনুরোধ" })).toBeVisible();
  await expect(w.page.getByText("সাপোর্টের উত্তর").first()).toBeVisible();

  // Another user never sees it.
  const other = await register(request, "worker");
  const o = await signedIn(browser, other);
  const theirs = await (await o.page.request.get("/api/v1/help/ticket")).json();
  expect(theirs.tickets).toEqual([]);
  await a.context.close();
  await w.context.close();
  await o.context.close();
});
