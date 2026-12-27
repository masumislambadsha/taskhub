import { readFileSync } from "node:fs";
import type { AxeResults } from "axe-core";
import type { BrowserContext, Page } from "@playwright/test";
import { routesFor, type NavRole } from "../src/lib/navigator/registry";
import { expect, test } from "./fixtures";
import { approveWorker, createTask, register, signedIn, signedInAs, unique } from "./helpers";

/**
 * Every page of every role, checked with axe-core against WCAG 2.1 A and AA: buttons and fields have a name, text can
 * be read on its background, tables that scroll can be reached with the keyboard. At the size of a phone and of a
 * desktop, light and dark. No page may show the name of a text in place of the text. The pages come from the
 * navigator's route table, so a new page there is checked too.
 */
const AXE = readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");
const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];
const SIZES = { phone: { width: 412, height: 839 }, desktop: { width: 1280, height: 800 } };
/** Pages that the navigator does not list. */
const MORE: Record<NavRole, string[]> = {
  public: ["/privacy", "/terms", "/forgot-password", "/reset-password?token=none"],
  worker: [],
  buyer: [],
  admin: ["/admin/activity", "/admin/payment-events", "/admin/profile", "/admin/security", "/admin/worker-applications"],
};
const TABS = 4;

/** The names of the texts in `messages/`. A page that shows one ("stats.fees") forgot to look the text up. */
const MESSAGES = JSON.parse(readFileSync("messages/en.json", "utf8")) as Record<string, unknown>;
const namesIn = (texts: object, path: string[] = []): string[] =>
  Object.entries(texts).flatMap(([key, text]) => (typeof text === "object" ? namesIn(text, [...path, key]) : path.map((_, i) => [...path.slice(i), key].join("."))));
const NAMES = new Set(namesIn(MESSAGES));
const isName = (word: string) => NAMES.has(word) || (/^\w+(\.\w+)+$/.test(word) && word.split(".")[0] in MESSAGES);

declare global {
  interface Window {
    axe: { run: (root: Document, options: object) => Promise<AxeResults> };
  }
}

async function problemsOn(page: Page, path: string): Promise<string[]> {
  const found: string[] = [];
  // Everything stands where it belongs, and nothing is still fading in.
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(path);
  await page.waitForLoadState("networkidle", { timeout: 5_000 }).catch(() => undefined);
  const landed = new URL(page.url()).pathname;
  if (landed !== path.split("?")[0]) found.push(`${path}: the page is ${landed}`);
  // What stands in <code> or <pre> is a name on purpose, like the event `submission.approved`.
  const words = await page.evaluate(() => {
    const texts = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const found: string[] = [];
    while (texts.nextNode()) if (!texts.currentNode.parentElement?.closest("script, style, noscript, code, pre")) found.push(texts.currentNode.textContent?.trim() ?? "");
    return found;
  });
  found.push(...words.filter(isName).map((name) => `${path}: shows the name of a text and not the text: ${name}`));
  await page.evaluate(AXE);
  // Colours are read as they end up, not halfway through a change.
  await page.evaluate(() => {
    const still = new CSSStyleSheet();
    still.replaceSync("*, *::before, *::after { transition: none !important; }");
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, still];
  });
  for (const [size, viewport] of Object.entries(SIZES)) {
    await page.setViewportSize(viewport);
    for (const theme of ["light", "dark"]) {
      const problems = await page.evaluate(
        async ([tags, dark]) => {
          document.documentElement.classList.toggle("dark", dark);
          if (dark) document.documentElement.setAttribute("data-theme", "dark");
          else document.documentElement.removeAttribute("data-theme");
          await new Promise((done) => setTimeout(done, 60));
          const { violations } = await window.axe.run(document, { runOnly: tags, resultTypes: ["violations"] });
          return violations.flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.html.replace(/\s+/g, " ").slice(0, 160)} (${[...n.any, ...n.all, ...n.none][0]?.message.slice(0, 150)})`));
        },
        [TAGS, theme === "dark"] as const,
      );
      found.push(...problems.map((p) => `${path}, ${size}, ${theme}: ${p}`));
    }
  }
  return found;
}

/** Several tabs at a time: the pages do not depend on each other. */
async function check(context: BrowserContext, paths: string[]) {
  const left = [...paths];
  const found: string[] = [];
  await Promise.all(
    Array.from({ length: TABS }, async () => {
      const page = await context.newPage();
      for (let path = left.shift(); path; path = left.shift()) found.push(...(await problemsOn(page, path)));
      await page.close();
    }),
  );
  expect(found, found.join("\n")).toEqual([]);
}

const pagesOf = (role: NavRole) => [...routesFor(role).filter((r) => role === "public" || !r.roles.includes("public")).map((r) => r.path), ...MORE[role]];

// Own accounts: the shared ones need their coins in other specs.
let worker: { context: BrowserContext; page: Page };
let buyer: { context: BrowserContext; page: Page };
/** Still has to send the documents, so this one sees the whole verification form. */
let newcomer: { context: BrowserContext; page: Page };
let openTask: string;

test.beforeAll(async ({ browser, playwright, baseURL }) => {
  const request = await playwright.request.newContext({ baseURL });
  const buyerUser = await register(request, "buyer", "readable-b");
  const workerUser = await register(request, "worker", "readable-w");
  const newUser = await register(request, "worker", "readable-n");
  await approveWorker(workerUser.email);
  [buyer, worker, newcomer] = [await signedIn(browser, buyerUser), await signedIn(browser, workerUser), await signedIn(browser, newUser)];
  // Lists with something in them: an open task, and one with work that waits for its review.
  openTask = (await createTask(buyer.page, { title: unique("Readable task"), requiredWorkers: 2 }))._id;
  const task = await createTask(buyer.page, { title: unique("Readable task"), requiredWorkers: 2 });
  const sent = await worker.page.request.post("/api/v1/submissions", {
    data: { taskId: task._id, details: "The link was opened and the screenshot is here.", proofLinks: ["https://example.com/proof"] },
    headers: { "idempotency-key": unique("submission") },
  });
  expect(sent.status(), await sent.text()).toBe(201);
  await request.dispose();
});

test("a visitor's pages can be read and used by everyone", async ({ context }) => {
  await check(context, [...pagesOf("public"), `/tasks/${openTask}`, "/help/levels"]);
});

test("the worker's pages can be read and used by everyone", async () => {
  await check(worker.context, [...pagesOf("worker"), `/worker/tasks/${openTask}`]);
  await check(newcomer.context, ["/worker/verification"]);
});

test("the buyer's pages can be read and used by everyone", async () => check(buyer.context, [...pagesOf("buyer"), `/buyer/tasks/${openTask}`, `/buyer/tasks/${openTask}/edit`]));

test("the admin's pages can be read and used by everyone", async ({ browser }) => {
  const { context } = await signedInAs(browser, "admin");
  await check(context, pagesOf("admin"));
  await context.close();
});
