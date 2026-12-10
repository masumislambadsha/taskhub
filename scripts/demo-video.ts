/**
 * `npm run demo:video`: records a scripted tour of TaskHub as a video (docs/demo/taskhub-demo.mp4 and a GIF preview).
 *
 * Starts a local production stack with the demo data (scripts/lib/local-stack.ts, the same recipe as
 * measure-stack.ts and demo-screenshots.ts), then drives the REAL UI with Playwright and Chromium, one recorded
 * browser context per scene at 1280x720, with a caption overlay and a visible cursor. Nothing is faked: the task is
 * created through the real task form, the submission through the real submit form, the approval through the real
 * review dialog, and every balance in a caption is read from the database at that moment. Then ffmpeg joins the
 * scenes (H.264) and makes the preview.
 *
 * It exits non-zero with a message naming the scene and step when an expected element or text is missing, and it
 * stops only the processes it started (each in its own process group, killed by PID), the in-memory MongoDB and
 * the browser. No Redis is started. Needs Chromium for Playwright (E2E_CHROMIUM=/path to use another) and ffmpeg.
 *
 * Env: DEMO_VIDEO_WEB_PORT (3700), DEMO_VIDEO_SOCKET_PORT (3701), DEMO_VIDEO_SKIP_BUILD=1 (reuse `.next`),
 * DEMO_VIDEO_SKIP_ENCODE=1 (only record the scene files), DEMO_VIDEO_OUT (docs/demo), DEMO_VERBOSE=1.
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium, expect, type Browser, type BrowserContext, type Locator, type Page } from "@playwright/test";
import mongoose from "mongoose";
import { DEMO_ADMIN, DEMO_BUYER, DEMO_WORKERS } from "@/lib/demo/demo";
import { getConversationId } from "@/lib/conversation";
import { SCENES, VIDEO_SIZE, captionText, concatList, sceneFileName, type VideoScene } from "@/lib/demo/video";
import { startLocalStack, type LocalStack } from "./lib/local-stack";

process.env.DEMO_MODE = "1"; // the demo seed refuses to run without it (and without "demo" in the database name)

const WEB_PORT = Number(process.env.DEMO_VIDEO_WEB_PORT ?? 3700);
const SOCKET_PORT = Number(process.env.DEMO_VIDEO_SOCKET_PORT ?? 3701);
const OUT_DIR = resolve(process.env.DEMO_VIDEO_OUT ?? "docs/demo");
const WORK_DIR = resolve("demo-video-out"); // raw scene files; git-ignored
const SCENE_DIR = join(WORK_DIR, "scenes");
// Throwaway passwords for this local run only; the database is in memory and is deleted when the script ends.
const passwords = { admin: "video-admin-pass-1", buyer: "video-buyer-pass-1", worker: "video-worker-pass-1" };
const WORKER = DEMO_WORKERS[0];

const NAV_PAUSE = 1800; // time the viewer gets to read a caption before the action
const AFTER_PAUSE = 1300; // time to look at the result

/** The in-page overlay: a caption bar and a cursor ring that follows the mouse and pulses on click. */
const OVERLAY = `
(() => {
  const KEY = "__demoCaption";
  if (!location.protocol.startsWith("http")) return;
  function build() {
    if (document.getElementById("demo-caption") || !document.documentElement) return;
    const root = document.documentElement;
    const style = document.createElement("style");
    style.id = "demo-overlay-style";
    style.textContent = \`
      #demo-caption{position:fixed;left:50%;bottom:22px;transform:translateX(-50%);z-index:2147483647;max-width:1120px;
        background:rgba(10,20,18,.88);color:#fff;font:600 24px/1.3 system-ui,sans-serif;padding:12px 22px;border-radius:12px;
        box-shadow:0 6px 24px rgba(0,0,0,.35);text-align:center;pointer-events:none}
      #demo-cursor{position:fixed;left:0;top:0;width:26px;height:26px;margin:-13px 0 0 -13px;border-radius:50%;z-index:2147483646;
        border:3px solid #ff3b30;background:rgba(255,59,48,.22);pointer-events:none;transition:transform .08s}
      #demo-cursor.down{transform:scale(1.7);background:rgba(255,59,48,.5)}\`;
    const cap = document.createElement("div");
    cap.id = "demo-caption";
    cap.textContent = sessionStorage.getItem(KEY) || "";
    cap.style.display = cap.textContent ? "block" : "none";
    const cur = document.createElement("div");
    cur.id = "demo-cursor";
    const pos = JSON.parse(sessionStorage.getItem("__demoPos") || "[640,360]");
    cur.style.left = pos[0] + "px"; cur.style.top = pos[1] + "px";
    root.append(style, cap, cur);
  }
  window.__demoSay = (t) => { sessionStorage.setItem(KEY, t); build(); const c = document.getElementById("demo-caption"); c.textContent = t; c.style.display = t ? "block" : "none"; };
  addEventListener("mousemove", (e) => { const c = document.getElementById("demo-cursor"); if (c) { c.style.left = e.clientX + "px"; c.style.top = e.clientY + "px"; } sessionStorage.setItem("__demoPos", JSON.stringify([e.clientX, e.clientY])); }, true);
  addEventListener("mousedown", () => document.getElementById("demo-cursor")?.classList.add("down"), true);
  addEventListener("mouseup", () => document.getElementById("demo-cursor")?.classList.remove("down"), true);
  // The framework can replace the document's children while it hydrates, so put the overlay back when it is gone.
  setInterval(build, 250);
  build();
})();
`;

class StepError extends Error {}

/** One recorded scene: wraps a page with caption, pause and cursor helpers, and names the step in errors. */
class Tour {
  step = -1;
  constructor(
    readonly scene: VideoScene,
    readonly page: Page,
  ) {}

  async say(detail?: string, pause = NAV_PAUSE): Promise<void> {
    this.step += 1;
    const text = captionText(this.scene, this.step, detail);
    await this.page.evaluate((t) => (window as unknown as { __demoSay: (s: string) => void }).__demoSay(t), text);
    await this.page.waitForTimeout(pause);
  }

  async hold(ms = AFTER_PAUSE): Promise<void> {
    await this.page.waitForTimeout(ms);
  }

  /** Moves the visible cursor to the element in a few steps, then clicks. */
  async click(target: Locator): Promise<void> {
    // Centre it: the caption bar sits at the bottom of the screen and must not cover what is clicked.
    await target.evaluate((el) => el.scrollIntoView({ block: "center", behavior: "smooth" }));
    await this.page.waitForTimeout(700);
    const box = await target.boundingBox();
    if (!box) throw new StepError("element has no box to click");
    await this.page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 18 });
    await this.page.waitForTimeout(350);
    await target.click();
  }

  async type(target: Locator, text: string): Promise<void> {
    await this.click(target);
    await target.pressSequentially(text, { delay: 28 });
  }

  async goto(url: string): Promise<void> {
    await this.page.goto(url);
    await this.page.waitForLoadState("networkidle").catch(() => undefined);
  }

  /** Fails with the scene and step in the message when the text is not on the page. */
  async expectText(text: string | RegExp, timeout = 30_000): Promise<void> {
    await expect(this.page.getByText(text).filter({ visible: true }).first(), `expected text ${String(text)}`).toBeVisible({ timeout });
  }
}

async function signIn(tour: Tour, base: string, email: string, password: string, area: RegExp): Promise<void> {
  const { page } = tour;
  await tour.type(page.getByPlaceholder("you@example.com"), email);
  await tour.type(page.getByPlaceholder("••••••••"), password);
  await tour.click(page.locator("form button[type=submit]"));
  await page.waitForURL(area, { timeout: 60_000 });
}

async function coinsOf(email: string): Promise<number> {
  const u = await mongoose.connection.db!.collection("users").findOne({ email }, { projection: { coins: 1 } });
  if (!u || typeof u.coins !== "number") throw new StepError(`no user or coin balance for ${email}`);
  return u.coins;
}

async function idOf(collection: string, filter: Record<string, unknown>): Promise<string> {
  const d = await mongoose.connection.db!.collection(collection).findOne(filter, { projection: { _id: 1 } });
  if (!d) throw new StepError(`no ${collection} document for ${JSON.stringify(filter)}`);
  return String(d._id);
}

type Ctx = { ctx: BrowserContext; page: Page; tour: Tour };

async function main(): Promise<void> {
  if (spawnSync("ffmpeg", ["-version"]).status !== 0 && !process.env.DEMO_VIDEO_SKIP_ENCODE) {
    throw new Error("ffmpeg is not installed (try: apt-get install -y ffmpeg). Set DEMO_VIDEO_SKIP_ENCODE=1 to only record the scenes.");
  }
  rmSync(WORK_DIR, { recursive: true, force: true });
  mkdirSync(SCENE_DIR, { recursive: true });

  const stack: LocalStack = await startLocalStack({
    webPort: WEB_PORT,
    socketPort: SOCKET_PORT,
    dbName: "taskhub_demo_video",
    passwords,
    skipBuild: process.env.DEMO_VIDEO_SKIP_BUILD === "1",
  });
  stackRef = stack;
  const base = stack.base;
  await mongoose.connect(stack.mongoUri);

  const browser: Browser = await chromium.launch(process.env.E2E_CHROMIUM ? { executablePath: process.env.E2E_CHROMIUM } : undefined);
  browserRef = browser;
  const open = async (scene: VideoScene, ip: string, storageState?: Awaited<ReturnType<BrowserContext["storageState"]>>): Promise<Ctx> => {
    const ctx = await browser.newContext({
      viewport: VIDEO_SIZE,
      recordVideo: { dir: join(WORK_DIR, "raw"), size: VIDEO_SIZE },
      extraHTTPHeaders: { "x-real-ip": ip },
      storageState,
    });
    await ctx.addInitScript(OVERLAY);
    if (process.env.DEMO_VERBOSE) {
      await ctx.addInitScript(() => {
        addEventListener("DOMContentLoaded", () => {
          new MutationObserver((ms) => ms.forEach((m) => {
            m.addedNodes.forEach((n) => console.log("added", (n as HTMLElement).className?.toString().slice(0, 60)));
            m.removedNodes.forEach((n) => console.log("removed", (n as HTMLElement).className?.toString().slice(0, 60)));
          })).observe(document.body, { childList: true });
          document.addEventListener("submit", (e) => console.log("submit event", e.defaultPrevented));
          document.addEventListener("click", (e) => console.log("click", (e.target as HTMLElement).tagName, ((e.target as HTMLElement).textContent ?? "").slice(0, 30)), true);
        });
      });
    }
    const page = await ctx.newPage();
    if (process.env.DEMO_VERBOSE) {
      page.on("console", (m) => console.error(`[browser ${m.type()}] ${m.text()}`));
      page.on("pageerror", (e) => console.error(`[browser pageerror] ${e.message}`));
    }
    return { ctx, page, tour: new Tour(scene, page) };
  };
  const finish = async (index: number, c: Ctx): Promise<void> => {
    const video = c.page.video();
    await c.ctx.close();
    renameSync(await video!.path(), join(SCENE_DIR, sceneFileName(index, SCENES[index])));
  };
  const scene = (id: string) => SCENES.findIndex((s) => s.id === id);

  const title = `Subscribe to our channel and comment (${new Date().toISOString().slice(11, 19)})`;
  const REWARD = 10;
  const SLOTS = 2;
  let buyerState!: Awaited<ReturnType<BrowserContext["storageState"]>>;
  let workerState!: Awaited<ReturnType<BrowserContext["storageState"]>>;

  try {
    // 1. Landing page and the language switch.
    {
      const c = await open(SCENES[0], "10.40.0.1");
      currentTour = c.tour;
      const { tour, page } = c;
      await tour.goto(base);
      await tour.say();
      await tour.say();
      await page.mouse.wheel(0, 500);
      await tour.hold(1500);
      await page.mouse.wheel(0, -500);
      await tour.hold(800);
      await tour.say();
      await tour.click(page.getByRole("button", { name: "বাংলা" }).first());
      await expect(page.locator("body"), "page did not switch to Bangla").toContainText(/[ঀ-৿]{4,}/, { timeout: 15_000 });
      await tour.hold(2200);
      await tour.say();
      await tour.click(page.getByRole("button", { name: "English" }).first());
      await expect(page.getByRole("button", { name: "English" }).first(), "page did not switch back to English").toHaveAttribute("aria-pressed", "true", { timeout: 15_000 });
      await tour.hold(1800);
      await finish(0, c);
    }

    // 2. The buyer signs in and posts a task through the real form.
    {
      const c = await open(SCENES[1], "10.40.0.2");
      currentTour = c.tour;
      const { tour, page } = c;
      await tour.goto(`${base}/login`);
      await tour.say();
      await signIn(tour, base, DEMO_BUYER.email, passwords.buyer, /\/buyer\//);
      await tour.expectText("Demo Buyer");
      const before = await coinsOf(DEMO_BUYER.email);
      await tour.say(`balance: ${before} coins`);
      await tour.hold(1200);
      await tour.click(page.getByRole("link", { name: "Post Task" }).first());
      await page.waitForURL(/\/buyer\/tasks\/new/);
      await tour.say();
      await tour.type(page.getByPlaceholder("e.g. Watch my YouTube video and comment"), title);
      await tour.type(page.getByPlaceholder("Describe the task in detail…"), "Open our channel, subscribe, and leave a short friendly comment under the latest video.");
      await tour.type(page.getByPlaceholder("What should workers submit as proof?"), "A screenshot showing the Subscribed button and your comment.");
      await tour.say();
      await tour.click(page.getByRole("button", { name: "Select category" }));
      await tour.hold(900);
      const option = page.getByRole("menuitemradio", { name: "Social Media" });
      await expect(option, "category option Social Media not found").toBeVisible();
      await tour.click(option);
      await expect(page.getByRole("button", { name: "Social Media" }), "category was not selected").toBeVisible();
      await tour.say();
      // Deadline: pick a day a week from now in the calendar popover (typing the digits does not set the form value).
      const dueLabel = new Date(Date.now() + 7 * 86400000).toLocaleDateString("en-US", { weekday: "long", year: "numeric", month: "long", day: "numeric" });
      await tour.click(page.locator("[class*=date-input-group__suffix] button").first());
      const day = page.getByRole("gridcell", { name: dueLabel });
      await expect(day, `calendar day "${dueLabel}" not found`).toBeVisible();
      await tour.hold(700);
      await tour.click(day);
      await expect(page.getByRole("spinbutton", { name: /year/i }).first(), "deadline was not set").toHaveText(String(new Date(Date.now() + 7 * 86400000).getFullYear()));
      // Both device boxes are ticked on purpose: with none ticked the form's validation fails silently
      // ("devices: expected array, received boolean"), a bug in the app that this recording does not hide or fix.
      await tour.click(page.getByLabel("Phone or tablet"));
      await tour.click(page.getByLabel("Computer"));
      const workers = page.locator("input[type=number]").nth(1);
      await tour.click(workers);
      await workers.fill(String(SLOTS));
      const pay = page.locator("input[type=number]").nth(2);
      await tour.click(pay);
      await pay.fill(String(REWARD));
      await tour.hold(1000);
      await tour.say();
      const total = SLOTS * REWARD;
      await tour.click(page.getByRole("button", { name: new RegExp(`Post Task \\(${total} coins\\)`) }));
      await expect(page.locator(".swal2-confirm"), "confirm dialog did not appear").toBeVisible({ timeout: 15_000 });
      await tour.hold(1500);
      await tour.click(page.locator(".swal2-confirm"));
      await page.waitForURL(/\/buyer\/tasks\/[0-9a-f]{24}/, { timeout: 30_000 });
      await tour.hold(1200);
      await tour.goto(`${base}/buyer/tasks`);
      await tour.expectText(title);
      const after = await coinsOf(DEMO_BUYER.email);
      if (after !== before - total) throw new StepError(`expected the buyer balance ${before} - ${total}, found ${after}`);
      await tour.say(`balance ${before} to ${after} coins, ${total} held in escrow`);
      await tour.hold(2200);
      buyerState = await c.ctx.storageState();
      await finish(1, c);
    }

    // 3. A worker signs in, finds the task and submits proof.
    {
      const c = await open(SCENES[2], "10.40.0.3");
      currentTour = c.tour;
      const { tour, page } = c;
      await tour.goto(`${base}/login`);
      await tour.say();
      await signIn(tour, base, WORKER.email, passwords.worker, /\/worker\//);
      await tour.expectText("Demo Worker");
      await tour.click(page.getByRole("link", { name: "Browse Tasks" }).first());
      await page.waitForURL(/\/worker\/tasks/);
      await tour.say();
      await tour.type(page.getByPlaceholder(/Search tasks/), "Subscribe to our channel");
      await tour.expectText(title);
      await tour.hold(1200);
      await tour.say();
      const card = page.locator("div").filter({ hasText: title }).filter({ has: page.getByRole("link", { name: "View Details" }).or(page.getByRole("button", { name: "View Details" })) }).last();
      await tour.click(card.getByRole("link", { name: "View Details" }).or(card.getByRole("button", { name: "View Details" })).first());
      await page.waitForURL(/\/worker\/tasks\/[0-9a-f]{24}/, { timeout: 30_000 });
      await tour.expectText(title);
      await tour.hold(1500);
      await tour.say();
      await tour.type(page.getByPlaceholder("Describe what you did and provide any relevant details…"), "I subscribed to the channel and commented under the latest video. The button now shows Subscribed.");
      await tour.type(page.getByPlaceholder("https://...").first(), "https://example.com/my-proof");
      await tour.hold(800);
      await tour.say();
      await tour.click(page.getByRole("button", { name: "Submit Work" }));
      await page.waitForURL(/\/worker\/submissions/, { timeout: 30_000 });
      const row = page.getByRole("row").filter({ hasText: title });
      await expect(row, "the new submission is not in the worker's list").toBeVisible();
      await expect(row.getByRole("cell", { name: "pending" }), "the submission is not pending").toBeVisible();
      await tour.hold(2500);
      workerState = await c.ctx.storageState();
      await finish(2, c);
    }

    // 4. The buyer approves and the balances change.
    {
      const c = await open(SCENES[3], "10.40.0.4", buyerState);
      currentTour = c.tour;
      const { tour, page } = c;
      await tour.goto(`${base}/buyer/submissions`);
      await tour.say();
      const row = page.getByRole("row").filter({ hasText: title });
      await expect(row, "the submission to review is not listed for the buyer").toBeVisible({ timeout: 30_000 });
      await tour.hold(1200);
      const workerBefore = await coinsOf(WORKER.email);
      await tour.say();
      await tour.click(row.getByRole("button", { name: "Review" }));
      await expect(page.getByRole("button", { name: "Approve" }), "review dialog has no Approve button").toBeVisible();
      await tour.hold(1500);
      await tour.say();
      await tour.click(page.getByRole("button", { name: "Approve" }));
      await expect.poll(() => coinsOf(WORKER.email), { timeout: 30_000, message: "the worker was not paid" }).toBeGreaterThan(workerBefore);
      const workerAfter = await coinsOf(WORKER.email);
      await tour.hold(1500);
      // Show the worker's side: the same browser, the worker's session cookie.
      await c.ctx.clearCookies();
      await c.ctx.addCookies(workerState.cookies);
      await tour.goto(`${base}/worker/earnings`);
      await tour.say(`worker ${workerBefore} to ${workerAfter} coins; buyer stays at ${await coinsOf(DEMO_BUYER.email)}, it was held in escrow already`);
      await tour.hold(3200);
      await finish(3, c);
    }

    // 5. The read-only demo admin.
    {
      const c = await open(SCENES[4], "10.40.0.5");
      currentTour = c.tour;
      const { tour, page } = c;
      await tour.goto(`${base}/login`);
      await tour.say();
      await signIn(tour, base, DEMO_ADMIN.email, passwords.admin, /\/admin\//);
      await tour.expectText("Read-only demo");
      await tour.say();
      await tour.hold(2200);
      await tour.goto(`${base}/admin/support`);
      await expect(page.getByText(/^Loading/), "admin page is still loading").toHaveCount(0, { timeout: 20_000 });
      await expect(page.getByRole("heading", { name: "Support" }), "Support page heading missing").toBeVisible();
      await tour.say();
      await tour.hold(2200);
      await tour.goto(`${base}/admin/ai-spend`);
      await expect(page.getByText(/^Loading/), "admin page is still loading").toHaveCount(0, { timeout: 20_000 });
      await expect(page.getByRole("heading", { name: /AI/i }).first(), "AI Spend page heading missing").toBeVisible();
      await tour.say();
      await tour.hold(2600);
      await finish(4, c);
    }

    // 6. The chat with the call buttons. The recorded browser is the worker; the buyer is a second, unrecorded browser.
    {
      const c = await open(SCENES[5], "10.40.0.6", workerState);
      const hidden = await browser.newContext({ viewport: VIDEO_SIZE, storageState: buyerState, extraHTTPHeaders: { "x-real-ip": "10.40.0.7" } });
      const buyerPage = await hidden.newPage();
      currentTour = c.tour;
      const { tour, page } = c;
      const taskId = await idOf("tasks", { title });
      const buyerId = await idOf("users", { email: DEMO_BUYER.email });
      const workerId = await idOf("users", { email: WORKER.email });
      const conv = getConversationId(taskId, workerId, buyerId);
      await buyerPage.goto(`${base}/buyer/dashboard`); // signed in and online, so the worker can call
      await buyerPage.waitForLoadState("networkidle").catch(() => undefined);
      const box = (p: Page) => p.getByPlaceholder(/^Message /).filter({ visible: true });
      const seen = (p: Page, t: string) => p.getByText(t).filter({ visible: true }).first();

      await tour.goto(`${base}/worker/tasks/${taskId}`);
      await tour.say();
      await tour.expectText(title);
      await tour.click(page.getByRole("button", { name: "Message Buyer" }));
      await page.waitForURL(/\/worker\/messages\?conv=/);
      await tour.say();
      const hello = "Hi! I finished the task, please have a look at my proof.";
      await tour.type(box(page), hello);
      await tour.hold(600);
      await tour.say();
      await page.keyboard.press("Enter");
      await expect(seen(page, hello), "the sent message is not shown").toBeVisible();
      // The buyer (second browser) opens the chat and answers.
      await buyerPage.goto(`${base}/buyer/messages?conv=${conv}&taskId=${taskId}&otherId=${workerId}&otherName=${encodeURIComponent(WORKER.name)}`);
      await expect(seen(buyerPage, hello), "the buyer did not receive the message").toBeVisible({ timeout: 30_000 });
      const reply = "Thanks, approving it now.";
      await box(buyerPage).fill(reply);
      await buyerPage.keyboard.press("Enter");
      await expect(seen(page, reply), "the buyer's reply did not arrive").toBeVisible({ timeout: 30_000 });
      const voice = page.getByRole("button", { name: "Voice call" });
      const video = page.getByRole("button", { name: "Video call" });
      await expect(voice, "voice call button missing").toBeEnabled({ timeout: 30_000 });
      await expect(video, "video call button missing").toBeEnabled();
      await tour.say();
      await page.mouse.move((await voice.boundingBox())!.x + 10, (await voice.boundingBox())!.y + 10, { steps: 20 });
      await tour.hold(1200);
      await page.mouse.move((await video.boundingBox())!.x + 10, (await video.boundingBox())!.y + 10, { steps: 20 });
      await tour.hold(2800);
      await hidden.close();
      await finish(5, c);
    }
  } catch (err) {
    if (process.env.DEMO_VERBOSE) console.error(await currentTour?.page.evaluate(() => [...document.querySelectorAll(".text-red-500,[role=alert],.Toastify,[class*=toast]")].map((e) => e.textContent).join("; ") + " | submit disabled: " + (document.querySelector("form button[type=submit]") as HTMLButtonElement | null)?.disabled).catch(() => "?"));
    await currentTour?.page.screenshot({ path: join(WORK_DIR, "failure.png"), fullPage: true }).catch(() => undefined);
    throw err;
  } finally {
    await browser.close().catch(() => undefined);
    browserRef = undefined;
  }

  await mongoose.disconnect();
  if (process.env.DEMO_VIDEO_SKIP_ENCODE === "1") return;
  await stack.stop();
  stackRef = undefined;
  encode();
}

/** Joins the scenes into one H.264 MP4 and makes the preview GIF (an 8x speed-up of the whole tour). */
function encode(): void {
  mkdirSync(OUT_DIR, { recursive: true });
  const files = readdirSync(SCENE_DIR).filter((f) => f.endsWith(".webm")).sort().map((f) => join(SCENE_DIR, f));
  if (files.length !== SCENES.length) throw new Error(`Expected ${SCENES.length} scene files, found ${files.length}`);
  const list = join(WORK_DIR, "concat.txt");
  writeFileSync(list, concatList(files));
  const mp4 = join(OUT_DIR, "taskhub-demo.mp4");
  const gif = join(OUT_DIR, "taskhub-demo-preview.gif");
  const run = (args: string[]) => {
    const r = spawnSync("ffmpeg", ["-y", "-loglevel", "error", ...args], { stdio: "inherit" });
    if (r.status !== 0) throw new Error(`ffmpeg failed: ffmpeg ${args.join(" ")}`);
  };
  run(["-f", "concat", "-safe", "0", "-i", list, "-vf", "fps=25,scale=1280:720,format=yuv420p", "-c:v", "libx264", "-preset", "slow", "-crf", "30", "-movflags", "+faststart", "-an", mp4]);
  run(["-i", mp4, "-vf", "setpts=PTS/8,fps=8,scale=720:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=96[p];[b][p]paletteuse=dither=bayer:bayer_scale=4", "-loop", "0", gif]);
  console.log(`Wrote ${mp4} and ${gif}`);
}

let stackRef: LocalStack | undefined;
let browserRef: Browser | undefined;
let currentTour: Tour | undefined;

async function cleanup(): Promise<void> {
  await browserRef?.close().catch(() => undefined);
  await stackRef?.stop();
  const left = (stackRef?.pids() ?? []).filter((pid) => existsSync(`/proc/${pid}`));
  if (left.length) console.error(`WARNING: processes started by this script may still be running: ${left.join(", ")}`);
}

for (const sig of ["SIGINT", "SIGTERM"] as const) process.on(sig, () => void cleanup().finally(() => process.exit(130)));

main()
  .then(async () => {
    await cleanup();
    process.exit(0);
  })
  .catch(async (err: unknown) => {
    const where = currentTour ? ` in scene "${currentTour.scene.id}" at step ${currentTour.step + 1}` : "";
    console.error(`\nDEMO VIDEO FAILED${where}:\n${err instanceof Error ? err.message : String(err)}\n`);
    await cleanup();
    process.exit(1);
  });
