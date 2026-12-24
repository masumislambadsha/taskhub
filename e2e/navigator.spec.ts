import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { signedInAs } from "./helpers";

/** Roadmap 5.8: with no AI key (as in CI) the box falls back to the closest pages; it never changes anything. */
test("Ctrl+K opens the navigator and suggests the right page without a model", async ({ page }) => {
  await page.goto("/login", { waitUntil: "networkidle" });
  await page.keyboard.press("Control+k");
  const box = page.getByRole("dialog", { name: "Take me to…" });
  await expect(box).toBeVisible();
  await box.getByRole("textbox").fill("show me the leaderboard");
  await box.getByRole("button", { name: "Go" }).click();
  const link = box.getByRole("link", { name: "Leaderboard" });
  await expect(link).toBeVisible();
  await link.click();
  await expect(page).toHaveURL(/\/leaderboard$/);

  // A signed-out visitor asking for an admin page gets nothing from the admin area.
  await page.waitForLoadState("networkidle");
  await page.keyboard.press("Control+k");
  const again = page.getByRole("dialog", { name: "Take me to…" });
  await again.getByRole("textbox").fill("open the audit log");
  await again.getByRole("button", { name: "Go" }).click();
  await expect(again.getByText(/couldn't tell where/i)).toBeVisible();
  await expect(again.getByRole("link", { name: /audit/i })).toHaveCount(0);
});

// The delay below is only seen by requests that do not go through the app's service worker.
test.use({ serviceWorkers: "block" });

/**
 * Plans of more than one step in a real browser. CI has no model, so the answer of the navigator's API is written here; what
 * is tested is what the browser does with it.
 */
async function ask(page: Page, actions: object[]) {
  await page.route("**/api/v1/navigator", (r) => r.fulfill({ json: { status: "plan", actions, say: null, dropped: 0 } }));
  await page.keyboard.press("Control+k");
  const box = page.getByRole("dialog", { name: "Take me to…" });
  await box.getByRole("textbox").fill("anything");
  await box.getByRole("button", { name: "Go" }).click();
}

test("a plan opens the worker's task list and sets the category, also when the server is slow", async ({ browser }) => {
  const { context, page } = await signedInAs(browser, "worker");
  await page.waitForLoadState("networkidle");
  // The menu has loaded the skeleton of the page in advance, so the address changes at once. The page itself comes later.
  await page.route(/[?&]_rsc=/, async (r) => {
    if (!r.request().headers()["next-router-prefetch"]) await new Promise((done) => setTimeout(done, 1500));
    await r.continue();
  });
  const lists: string[] = [];
  page.on("request", (r) => void (r.url().includes("/api/v1/tasks?") && lists.push(new URL(r.url()).searchParams.get("category") ?? "")));
  await ask(page, [
    { type: "navigate", route: "/worker/tasks" },
    { type: "set_filter", route: "/worker/tasks", name: "category", value: "App Testing" },
  ]);
  await expect(page).toHaveURL(/\/worker\/tasks$/);
  await expect.poll(() => lists.at(-1), { timeout: 15_000 }).toBe("App Testing");
  await context.close();
});

test("a plan goes over two pages: a section of one, then the search field of the other", async ({ page }) => {
  await page.goto("/faq", { waitUntil: "networkidle" });
  await ask(page, [
    { type: "navigate", route: "/leaderboard" },
    { type: "scroll_to_section", route: "/leaderboard", sectionId: "full-rankings" },
    { type: "navigate", route: "/tasks" },
    { type: "focus_field", route: "/tasks", field: "search" },
  ]);
  await expect(page).toHaveURL(/\/tasks$/, { timeout: 20_000 });
  await expect(page.locator("#nav-field-search")).toBeFocused({ timeout: 15_000 });
});
