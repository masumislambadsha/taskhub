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

/**
 * The nonce-based policy (src/proxy.ts): every page gets a fresh nonce, no script-src allows
 * 'unsafe-inline', and the real pages (landing, sign-in, signed-in screens with the realtime socket)
 * still hydrate with no violation reported by the browser. Run against a production build
 * (E2E_BUILD=1), which is what CI does.
 */
test.describe("nonce-based content security policy", () => {
  const listen = `
    window.__cspViolations = [];
    document.addEventListener("securitypolicyviolation", (e) => {
      window.__cspViolations.push(e.violatedDirective + " " + e.blockedURI + " " + (e.sample || ""));
    });
  `;
  type Win = { __cspViolations: string[]; __xss?: number };

  test("every response has its own nonce and script-src never allows unsafe-inline", async ({ request }) => {
    const nonces = new Set<string>();
    for (const path of ["/", "/", "/login"]) {
      const csp = (await request.get(path)).headers()["content-security-policy"];
      const script = csp.split("; ").find((d) => d.startsWith("script-src "))!;
      expect(script).toContain("'strict-dynamic'");
      expect(script).not.toContain("'unsafe-inline'");
      nonces.add(script.match(/'nonce-([^']+)'/)![1]);
    }
    expect(nonces.size).toBe(3);
  });

  test("the landing page and the sign-in pages load with no violation and no console error", async ({ browser }) => {
    const context = await browser.newContext();
    await context.addInitScript(listen);
    const page = await context.newPage();
    const errors: string[] = [];
    page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    page.on("pageerror", (e) => errors.push(e.message));
    for (const path of ["/", "/login", "/register"]) {
      await page.goto(path);
      await page.waitForLoadState("networkidle");
      await expect(page.locator("body")).toBeVisible();
    }
    const violations = await page.evaluate(() => (window as unknown as Win).__cspViolations);
    expect(violations, violations.join("\n")).toEqual([]);
    expect(errors, errors.join("\n")).toEqual([]);
    await context.close();
  });

  test("a signed-in page (with the realtime socket) loads with no violation, and an injected handler is blocked", async ({ browser, request }) => {
    const worker = await register(request, "worker");
    const { context, page } = await signedIn(browser, worker);
    await context.addInitScript(listen);
    const errors: string[] = [];
    page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    page.on("pageerror", (e) => errors.push(e.message));
    for (const path of ["/worker/dashboard", "/worker/messages", "/worker/tasks"]) {
      await page.goto(path);
      await page.waitForLoadState("networkidle");
    }
    expect(await page.evaluate(() => (window as unknown as Win).__cspViolations)).toEqual([]);

    // The scripts carry the nonce (the browser hides the attribute but keeps the property).
    expect(await page.evaluate(() => [...document.scripts].some((s) => s.nonce !== ""))).toBe(true);

    // What an XSS payload would do: insert markup with an inline event handler. The policy must refuse to run it.
    await page.evaluate(() => {
      document.body.insertAdjacentHTML("beforeend", '<img src="x" onerror="window.__xss = 1">');
    });
    await page.waitForTimeout(500);
    expect(await page.evaluate(() => (window as unknown as Win).__xss)).toBeUndefined();
    const after = await page.evaluate(() => (window as unknown as Win).__cspViolations);
    expect(after.some((v) => v.startsWith("script-src")), after.join("\n")).toBe(true);

    expect(errors.filter((e) => !/Content Security Policy|Failed to load resource/i.test(e)), errors.join("\n")).toEqual([]);
    await context.close();
  });
});
