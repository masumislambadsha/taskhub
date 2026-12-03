/**
 * `npm run test:e2e`: starts everything the browser tests need, runs them, and stops it.
 *   - an in-memory MongoDB replica set (transactions need one),
 *   - the Next.js app (production build when E2E_BUILD=1, else the dev server),
 *   - the realtime (Socket.io) server,
 * then runs Playwright against them. No payment gateway, email or AI service is used.
 * Extra arguments go to `playwright test` (for example `-g chat`).
 */
import { spawn, type ChildProcess } from "node:child_process";
import { MongoMemoryReplSet } from "mongodb-memory-server";

const WEB_PORT = Number(process.env.E2E_WEB_PORT ?? 3100);
const SOCKET_PORT = Number(process.env.E2E_SOCKET_PORT ?? 3101);
const secret = "e2e-secret-e2e-secret-e2e-secret-123456";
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
      const res = await fetch(url);
      if (res.status < 500) return;
    } catch {
      // not up yet
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error(`${url} did not come up in ${ms / 1000}s`);
}

function stopAll() {
  for (const c of children) c.kill("SIGKILL");
}
for (const sig of ["SIGINT", "SIGTERM", "exit"] as const) process.on(sig, () => stopAll());

async function main() {
  const mongod = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  const mongoUri = mongod.getUri("taskhub_e2e");
  const base = `http://localhost:${WEB_PORT}`;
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
    LOG_LEVEL: process.env.E2E_VERBOSE ? "error" : "silent",
    REDIS_URL: "",
    NODE_ENV: process.env.E2E_BUILD === "1" ? "production" : "development",
  };

  start("socket", "node", ["server/index.js"], { ...env, PORT: String(SOCKET_PORT), ALLOWED_ORIGINS: base });
  if (process.env.E2E_BUILD === "1") {
    await new Promise<void>((resolve, reject) => spawn("npx", ["next", "build"], { env: { ...process.env, ...env } as NodeJS.ProcessEnv, stdio: "inherit" }).on("exit", (c) => (c === 0 ? resolve() : reject(new Error("build failed")))));
    start("web", "npx", ["next", "start", "-p", String(WEB_PORT)], env);
  } else {
    start("web", "npx", ["next", "dev", "-p", String(WEB_PORT)], env);
  }
  await waitFor(`${base}/api/health`);
  await waitFor(`http://localhost:${SOCKET_PORT}/health`);

  const code = await new Promise<number>((resolve) => {
    const pw = spawn("npx", ["playwright", "test", ...process.argv.slice(2)], {
      env: { ...process.env, E2E_BASE_URL: base, E2E_MONGODB_URI: mongoUri, E2E_SOCKET_URL: `http://localhost:${SOCKET_PORT}` },
      stdio: "inherit",
    });
    pw.on("exit", (c) => resolve(c ?? 1));
  });

  for (const c of children) c.kill("SIGTERM");
  await mongod.stop();
  process.exit(code);
}

main().catch((e) => {
  console.error(e);
  for (const c of children) c.kill("SIGTERM");
  process.exit(1);
});
