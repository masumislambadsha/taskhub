/**
 * The `test` every spec imports (instead of "@playwright/test"): the same, except that a full page load (`goto`,
 * `reload`) returns only after the streamed page has settled.
 *
 * Why: every page sits under the root `loading.tsx`, so Next streams it as a Suspense boundary. The server sends the
 * content inside `<div hidden id="S:0">` (and `S:1`, `S:2`, ...); React 19 batches the reveal and removes that div only
 * a moment later. In between (measured: 70 to 130 ms on an idle machine, longer on a slow CI runner) the client has
 * already rendered the same content visibly, so the document holds TWO copies of every label, heading and input: one
 * visible, one inside the hidden div. `getByText`/`getByPlaceholder` match both (Playwright counts hidden elements) and
 * a strict-mode violation is thrown at once, not retried. That was the "resolved to 2 elements" failure of
 * e2e/i18n.spec.ts (landing FAQ) and e2e/task-form.spec.ts, on pull requests that changed nothing near them.
 * It is a harmless transient of streaming, not a double render: the copy is gone once React has revealed the boundary.
 *
 * Waiting for the hidden segments to be gone loosens nothing: every assertion still runs, only against a settled DOM.
 * If they never go (a page that failed to stream) the wait gives up after 10 s and the test's own assertions fail on
 * what is really there.
 */
import { test as base, expect, type Browser, type BrowserContext, type Page } from "@playwright/test";

export * from "@playwright/test";
export { expect };

/** Resolves when no streamed `<div hidden id="S:n">` segment is left in the document. */
export async function streamSettled(page: Page): Promise<void> {
  await page
    .waitForFunction(() => !document.querySelector('div[hidden][id^="S:"]'), undefined, { timeout: 10_000 })
    // A navigation, a closed page or a timeout must not hide the real result of the test.
    .catch(() => undefined);
}

function settlePage(page: Page): Page {
  for (const name of ["goto", "reload"] as const) {
    const original = page[name].bind(page) as (...args: unknown[]) => Promise<unknown>;
    (page as unknown as Record<string, unknown>)[name] = async (...args: unknown[]) => {
      const response = await original(...args);
      await streamSettled(page);
      return response;
    };
  }
  return page;
}

/**
 * Script errors that nobody caught, in any page of the running test. A page can look right and still throw: when the
 * browser builds something else than the server sent, React throws the server's page away and builds it again. Nobody
 * sees that in a picture, so every test fails on it.
 */
const pageErrors: string[] = [];

function settleContext<T extends BrowserContext>(context: T): T {
  context.on("weberror", (e) => pageErrors.push(`${e.page()?.url() ?? "?"}: ${e.error().message.slice(0, 300)}`));
  const newPage = context.newPage.bind(context);
  context.newPage = async () => settlePage(await newPage());
  return context;
}

function settleBrowser(browser: Browser): Browser {
  const newContext = browser.newContext.bind(browser);
  browser.newContext = async (options) => settleContext(await newContext(options));
  const newPage = browser.newPage.bind(browser);
  browser.newPage = async (options) => settlePage(await newPage(options));
  return browser;
}

export const test = base.extend<{ noPageErrors: void }, object>({
  noPageErrors: [
    async ({}, provide) => {
      pageErrors.length = 0;
      await provide();
      expect(pageErrors, "a page threw a script error").toEqual([]);
    },
    { auto: true },
  ],
  browser: [async ({ browser }, provide) => provide(settleBrowser(browser)), { scope: "worker" }],
  context: async ({ context }, provide) => provide(settleContext(context)),
  page: async ({ page }, provide) => provide(settlePage(page)),
});
