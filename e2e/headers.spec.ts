import { expect, test } from "@playwright/test";
import { register, signedIn } from "./helpers";

/** The security headers are sent, and the app still works under the content security policy. */
test("security headers are set and nothing is blocked by the content security policy", async ({ browser, request }) => {
  const res = await request.get("/login");
  const h = res.headers();
  expect(h["x-frame-options"]).toBe("DENY");
  expect(h["x-content-type-options"]).toBe("nosniff");
  expect(h["referrer-policy"]).toBe("strict-origin-when-cross-origin");
  expect(h["content-security-policy"]).toContain("frame-ancestors 'none'");
  expect(h["content-security-policy"]).toContain("object-src 'none'");

  // Signing in and opening real pages (chat opens a Socket.io connection) must trigger no violation.
  const worker = await register(request, "worker");
  const { context, page } = await signedIn(browser, worker);
  const problems: string[] = [];
  page.on("console", (m) => /content security policy|refused to (load|connect|execute|apply)/i.test(m.text()) && problems.push(m.text()));
  page.on("pageerror", (e) => /content security policy/i.test(e.message) && problems.push(e.message));
  for (const path of ["/worker/dashboard", "/worker/messages", "/worker/verification", "/worker/tasks"]) {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
  }
  expect(problems, problems.join("\n")).toEqual([]);
  await context.close();
});

test("the API documentation page and the OpenAPI document are served", async ({ page, request }) => {
  const spec = await (await request.get("/api/openapi")).json();
  expect(spec.openapi).toBe("3.1.0");
  expect(Object.keys(spec.paths).length).toBeGreaterThan(40);
  const problems: string[] = [];
  page.on("console", (m) => /content security policy|refused to/i.test(m.text()) && problems.push(m.text()));
  await page.goto("/api/docs");
  await expect(page.getByRole("heading", { name: /TaskHub API/ })).toBeVisible();
  await expect(page.getByText("/api/v1/submissions").first()).toBeVisible();
  expect(problems).toEqual([]);
});
