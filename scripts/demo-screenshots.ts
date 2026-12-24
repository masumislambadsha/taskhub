/**
 * `npm run demo:screenshots`: takes the README screenshots (docs/screenshots/*.png).
 *
 * Starts an in-memory MongoDB replica set named like a demo database, seeds the demo
 * accounts and sample data into it (the same `seedDemo` that `npm run demo:seed` runs),
 * builds the app and starts it with the realtime server on ports 3500 and 3501, signs in
 * as the demo admin, buyer and worker in a real Chromium, and saves 2x screenshots,
 * compressed with sharp. Needs Chromium for Playwright (`chromium.launch()` with no options;
 * set E2E_CHROMIUM=/path/to/chromium to use another binary). Nothing here talks to a real
 * database or a payment, email or AI service.
 */
import { spawn, type ChildProcess } from "node:child_process";
import { mkdirSync } from "node:fs";
import { chromium, type BrowserContext, type Page } from "@playwright/test";
import mongoose from "mongoose";
import sharp from "sharp";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import { DEMO_ADMIN, DEMO_BUYER, DEMO_WORKERS, seedDemo } from "@/lib/demo/demo";

const WEB_PORT = Number(process.env.DEMO_WEB_PORT ?? 3500);
const SOCKET_PORT = Number(process.env.DEMO_SOCKET_PORT ?? 3501);
const OUT = "docs/screenshots";
const secret = "demo-shots-secret-demo-shots-secret-123456";
// Throwaway passwords for this local run only; the database is in memory and is deleted when the script ends.
const passwords = { admin: "shots-admin-pass-1", buyer: "shots-buyer-pass-1", worker: "shots-worker-pass-1" };
const children: ChildProcess[] = [];

function start(name: string, cmd: string, args: string[], env: Record<string, string>): ChildProcess {
  const p = spawn(cmd, args, { env: { ...process.env, ...env }, stdio: ["ignore", "pipe", "pipe"] });
  p.stdout?.on("data", (d) => process.env.E2E_VERBOSE && process.stdout.write(`[${name}] ${d}`));
  p.stderr?.on("data", (d) => process.env.E2E_VERBOSE && process.stderr.write(`[${name}] ${d}`));
  children.push(p);
  return p;
}

async function waitFor(url: string, ms = 180_000): Promise<void> {
  const until = Date.now() + ms;
  while (Date.now() < until) {
    try {
      if ((await fetch(url)).status < 500) return;
    } catch {
      // not up yet
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error(`${url} did not come up in ${ms / 1000}s`);
}

const stopAll = () => children.forEach((c) => c.kill("SIGKILL"));
for (const sig of ["SIGINT", "SIGTERM", "exit"] as const) process.on(sig, stopAll);

async function login(context: BrowserContext, base: string, email: string, password: string, role: string): Promise<Page> {
  const page = await context.newPage();
  await page.goto(`${base}/login`);
  await page.getByPlaceholder("you@example.com").fill(email);
  await page.getByPlaceholder("••••••••").fill(password);
  await page.locator("form button[type=submit]").click();
  await page.waitForURL(new RegExp(`/${role}/`), { timeout: 60_000 });
  return page;
}

/** Saves a 2x viewport screenshot as a palette PNG (sharp), small enough to commit. */
async function shot(page: Page, file: string, path: string, base: string): Promise<void> {
  if (!page.url().startsWith(`${base}${path}`)) await page.goto(`${base}${path}`);
  await page.waitForLoadState("networkidle").catch(() => undefined);
  await page.waitForTimeout(2500); // entrance animations
  const raw = await page.screenshot({ type: "png" });
  const info = await sharp(raw).png({ palette: true, quality: 80, effort: 10, compressionLevel: 9 }).toFile(`${OUT}/${file}`);
  console.log(`${file}: ${info.width}x${info.height}, ${(info.size / 1024).toFixed(0)} KB`);
}

async function main() {
  mkdirSync(OUT, { recursive: true });
  const mongod = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  const mongoUri = mongod.getUri("taskhub_demo_screenshots");
  const base = `http://localhost:${WEB_PORT}`;

  await mongoose.connect(mongoUri);
  const summary = await seedDemo(passwords);
  console.log("Seeded:", JSON.stringify(summary));
  await mongoose.disconnect();

  const env: Record<string, string> = {
    MONGODB_URI: mongoUri,
    NEXTAUTH_SECRET: secret,
    AUTH_SECRET: secret,
    NEXTAUTH_URL: base,
    NEXT_PUBLIC_APP_URL: base,
    AUTH_TRUST_HOST: "true",
    SOCKET_JWT_SECRET: secret,
    NEXT_PUBLIC_SOCKET_URL: `http://localhost:${SOCKET_PORT}`,
    MFA_ENFORCED: "false",
    LOG_LEVEL: "silent",
    REDIS_URL: "",
    INLINE_JOBS: "0", // the pictures show the seeded data
    NODE_ENV: "production",
  };
  start("socket", "node", ["server/index.js"], { ...env, PORT: String(SOCKET_PORT), ALLOWED_ORIGINS: base });
  await new Promise<void>((resolve, reject) =>
    spawn("npx", ["next", "build"], { env: { ...process.env, ...env } as NodeJS.ProcessEnv, stdio: "inherit" }).on("exit", (c) =>
      c === 0 ? resolve() : reject(new Error("build failed")),
    ),
  );
  start("web", "npx", ["next", "start", "-p", String(WEB_PORT)], env);
  await waitFor(`${base}/api/health`);
  await waitFor(`http://localhost:${SOCKET_PORT}/health`);

  const browser = await chromium.launch(process.env.E2E_CHROMIUM ? { executablePath: process.env.E2E_CHROMIUM } : undefined);
  const newContext = (ip: string) =>
    browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, extraHTTPHeaders: { "x-real-ip": ip } });
  try {
    // Signed out: landing page and the public task list.
    const anon = await newContext("10.20.0.1");
    const pub = await anon.newPage();
    await pub.goto(base);
    await shot(pub, "landing.png", "/", base);
    await shot(pub, "task-list.png", "/tasks", base);
    await anon.close();

    const workerCtx = await newContext("10.20.0.2");
    const worker = await login(workerCtx, base, DEMO_WORKERS[0].email, passwords.worker, "worker");
    await shot(worker, "worker-dashboard.png", "/worker/dashboard", base);
    // The same screen in Bangla (the language is kept in a cookie).
    await workerCtx.addCookies([{ name: "NEXT_LOCALE", value: "bn", url: base }]);
    await worker.goto(`${base}/worker/dashboard`);
    await shot(worker, "worker-dashboard-bn.png", "/worker/dashboard", base);
    await workerCtx.close();

    const buyerCtx = await newContext("10.20.0.3");
    const buyer = await login(buyerCtx, base, DEMO_BUYER.email, passwords.buyer, "buyer");
    await shot(buyer, "buyer-dashboard.png", "/buyer/dashboard", base);
    await buyerCtx.close();

    const adminCtx = await newContext("10.20.0.4");
    const admin = await login(adminCtx, base, DEMO_ADMIN.email, passwords.admin, "admin");
    await shot(admin, "admin-dashboard.png", "/admin/dashboard", base);
    await adminCtx.close();
  } finally {
    await browser.close();
  }
  stopAll();
  await mongod.stop();
}

main()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error(e);
    stopAll();
    process.exit(1);
  });
