import { expect, test } from "@playwright/test";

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
