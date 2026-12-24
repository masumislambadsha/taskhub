/**
 * `npx tsx scripts/measure-stack.ts`: a local PRODUCTION stack for Lighthouse and OWASP ZAP runs.
 *
 * Starts an in-memory MongoDB replica set named like a demo database, seeds the demo data (the same
 * `seedDemo` as `npm run demo:seed`), builds the app (skipped with MEASURE_SKIP_BUILD=1 when `.next` is
 * a production build from this commit), starts `next start` and the realtime server, signs in as the demo
 * worker and buyer in a real Chromium and writes their session cookies to MEASURE_OUT (default
 * `measure-out/stack.json`, together with a task id for `/tasks/<id>`). Then it keeps running until killed.
 * Nothing here talks to a real database or a payment, email or AI service.
 *
 * Ports: MEASURE_WEB_PORT (3600), MEASURE_SOCKET_PORT (3601). Needs Chromium for Playwright
 * (E2E_CHROMIUM=/path/to/chromium to use another binary).
 */
import { spawn, type ChildProcess } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { chromium } from "@playwright/test";
import mongoose from "mongoose";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import { DEMO_BUYER, DEMO_WORKERS, seedDemo } from "@/lib/demo/demo";

const WEB_PORT = Number(process.env.MEASURE_WEB_PORT ?? 3600);
const SOCKET_PORT = Number(process.env.MEASURE_SOCKET_PORT ?? 3601);
const OUT = process.env.MEASURE_OUT ?? "measure-out/stack.json";
const secret = "measure-secret-measure-secret-measure-123456";
// Throwaway passwords for this local run only; the database is in memory and is deleted when the script ends.
const passwords = { admin: "measure-admin-pass-1", buyer: "measure-buyer-pass-1", worker: "measure-worker-pass-1" };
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

async function main() {
  const mongod = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  const mongoUri = mongod.getUri("taskhub_demo_measure");
  const base = `http://localhost:${WEB_PORT}`;

  await mongoose.connect(mongoUri);
  console.log("Seeded:", JSON.stringify(await seedDemo(passwords)));
  const task = await mongoose.connection.db!.collection("tasks").findOne({}, { projection: { _id: 1 } });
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
    INLINE_JOBS: "0", // no background jobs while a page is measured
    NODE_ENV: "production",
  };
  start("socket", "node", ["server/index.js"], { ...env, PORT: String(SOCKET_PORT), ALLOWED_ORIGINS: base });
  if (process.env.MEASURE_SKIP_BUILD !== "1") {
    await new Promise<void>((resolve, reject) =>
      spawn("npx", ["next", "build"], { env: { ...process.env, ...env } as NodeJS.ProcessEnv, stdio: "inherit" }).on("exit", (c) =>
        c === 0 ? resolve() : reject(new Error("build failed")),
      ),
    );
  }
  start("web", "npx", ["next", "start", "-p", String(WEB_PORT)], env);
  await waitFor(`${base}/api/health`);
  await waitFor(`http://localhost:${SOCKET_PORT}/health`);

  const browser = await chromium.launch(process.env.E2E_CHROMIUM ? { executablePath: process.env.E2E_CHROMIUM } : undefined);
  const cookies: Record<string, string> = {};
  try {
    for (const [role, email, pw, ip] of [
      ["worker", DEMO_WORKERS[0].email, passwords.worker, "10.30.0.2"],
      ["buyer", DEMO_BUYER.email, passwords.buyer, "10.30.0.3"],
    ] as const) {
      const ctx = await browser.newContext({ extraHTTPHeaders: { "x-real-ip": ip } });
      const page = await ctx.newPage();
      await page.goto(`${base}/login`);
      await page.getByPlaceholder("you@example.com").fill(email);
      await page.getByPlaceholder("••••••••").fill(pw);
      await page.locator("form button[type=submit]").click();
      await page.waitForURL(new RegExp(`/${role}/`), { timeout: 60_000 });
      cookies[role] = (await ctx.cookies()).map((c) => `${c.name}=${c.value}`).join("; ");
      await ctx.close();
    }
  } finally {
    await browser.close();
  }
  mkdirSync(dirname(OUT), { recursive: true });
  writeFileSync(OUT, JSON.stringify({ base, taskId: String(task?._id ?? ""), cookies }, null, 2));
  console.log(`READY ${base} (stack info in ${OUT})`);
  await new Promise(() => undefined); // run until killed
}

main().catch((err) => {
  console.error(err);
  stopAll();
  process.exit(1);
});
