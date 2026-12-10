/**
 * `npm run test:e2e`: starts everything the browser tests need, runs them, and stops it.
 *   - an in-memory MongoDB replica set (transactions need one),
 *   - the Next.js app (production build when E2E_BUILD=1, else the dev server),
 *   - the realtime (Socket.io) server,
 *   - a fake Resend API that keeps every email in memory (the app is pointed at it with
 *     RESEND_BASE_URL, so the real email code runs and the tests read the mail from it),
 *   - a fake Stripe API for buyer top-up (the app is pointed at it with E2E_STRIPE_API_URL),
 * then runs Playwright against them. No real payment gateway, email or AI service is used.
 * With E2E_BUILD=1 (or E2E_AUTO_APPROVE=1, which needs the production build) it also starts a second
 * stack for e2e/auto-approve.spec.ts: a Redis server, the BullMQ worker (src/worker/index.ts) and a
 * second app instance with REDIS_URL and a short AUTO_APPROVE_AFTER_MS, all on the same database.
 * The main app keeps REDIS_URL empty and the 72-hour window, so the other specs are unaffected.
 * E2E_AUTO_APPROVE=0 turns the second stack off (the spec is then skipped).
 * Admin two-factor stays ON (the production default): the tests enrol an admin for real.
 * Extra arguments go to `playwright test` (for example `-g chat`).
 */
import { spawn, type ChildProcess } from "node:child_process";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { randomBytes } from "node:crypto";
import { connect } from "node:net";
import { MongoMemoryReplSet } from "mongodb-memory-server";

const WEB_PORT = Number(process.env.E2E_WEB_PORT ?? 3100);
const SOCKET_PORT = Number(process.env.E2E_SOCKET_PORT ?? 3101);
const MAIL_PORT = Number(process.env.E2E_MAIL_PORT ?? WEB_PORT + 2);
const STRIPE_PORT = Number(process.env.E2E_STRIPE_PORT ?? WEB_PORT + 3);
const AUTO_APPROVE = process.env.E2E_AUTO_APPROVE ? process.env.E2E_AUTO_APPROVE === "1" : process.env.E2E_BUILD === "1";
const WEB2_PORT = Number(process.env.E2E_AUTO_WEB_PORT ?? WEB_PORT + 10);
const REDIS_PORT = Number(process.env.E2E_REDIS_PORT ?? WEB_PORT + 11);
const WORKER_PORT = Number(process.env.E2E_WORKER_PORT ?? WEB_PORT + 12);
/** The review window of the second stack: long enough to see a countdown, short enough for a test. */
const AUTO_APPROVE_AFTER_MS = process.env.E2E_AUTO_APPROVE_AFTER_MS ?? "90000";
const secret = "e2e-secret-e2e-secret-e2e-secret-123456";
const children: ChildProcess[] = [];

function start(name: string, cmd: string, args: string[], env: Record<string, string>): ChildProcess {
  const p = spawn(cmd, args, { env: { ...process.env, ...env }, stdio: ["ignore", "pipe", "pipe"], detached: true });
  p.stdout?.on("data", (d) => process.env.E2E_VERBOSE && process.stdout.write(`[${name}] ${d}`));
  p.stderr?.on("data", (d) => process.env.E2E_VERBOSE && process.stderr.write(`[${name}] ${d}`));
  children.push(p);
  return p;
}

/**
 * Stops a service and everything it started. The app is launched through `npx`, so killing only the child left the
 * `next-server` grandchild running: it kept the port, with a database that was already gone, and the next run's health
 * check then hit that stale server and saw 500s. Each service runs in its own process group, so the group is killed.
 */
function killTree(c: ChildProcess, signal: NodeJS.Signals): void {
  try {
    if (c.pid) process.kill(-c.pid, signal);
    else c.kill(signal);
  } catch {
    try {
      c.kill(signal);
    } catch {
      // already gone
    }
  }
}

async function waitFor(url: string, ms = 180_000, okOnly = false): Promise<void> {
  const until = Date.now() + ms;
  while (Date.now() < until) {
    try {
      const res = await fetch(url);
      if (okOnly ? res.ok : res.status < 500) return;
    } catch {
      // not up yet
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error(`${url} did not come up in ${ms / 1000}s`);
}

const servers: Server[] = [];

async function readBody(req: IncomingMessage): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const c of req) chunks.push(c as Buffer);
  return Buffer.concat(chunks).toString("utf8");
}

function json(res: ServerResponse, status: number, body: unknown) {
  res.writeHead(status, { "content-type": "application/json" });
  res.end(JSON.stringify(body));
}

function listen(handler: (req: IncomingMessage, res: ServerResponse) => Promise<unknown>, port: number): Promise<void> {
  const server = createServer((req, res) => {
    handler(req, res).catch((err) => json(res, 500, { message: String(err), name: "application_error", statusCode: 500 }));
  });
  servers.push(server);
  return new Promise((resolve) => server.listen(port, "127.0.0.1", resolve));
}

/**
 * A stand-in for the Resend API: `POST /emails` keeps the message, `GET /_mail?to=<address>` lists
 * the messages sent to an address (newest last). The app's real email code runs against it.
 */
interface CaughtMail {
  id: string;
  to: string[];
  subject: string;
  html: string;
  sentAt: number;
}
async function startMailCatcher(): Promise<void> {
  const mails: CaughtMail[] = [];
  await listen(async (req, res) => {
    const url = new URL(req.url ?? "/", "http://x");
    if (req.method === "POST" && url.pathname === "/emails") {
      const body = JSON.parse(await readBody(req)) as { to: string | string[]; subject: string; html?: string; text?: string };
      const id = randomBytes(8).toString("hex");
      mails.push({ id, to: ([] as string[]).concat(body.to).map((a) => a.toLowerCase()), subject: body.subject, html: body.html ?? body.text ?? "", sentAt: Date.now() });
      return json(res, 200, { id });
    }
    if (req.method === "GET" && url.pathname === "/_mail") {
      const to = url.searchParams.get("to")?.toLowerCase();
      return json(res, 200, mails.filter((m) => !to || m.to.includes(to)));
    }
    json(res, 404, { name: "not_found", message: "not found", statusCode: 404 });
  }, MAIL_PORT);
}

/**
 * A stand-in for the Stripe API with just what buyer top-up uses: create a Checkout Session, read
 * it back, and a checkout page where the "buyer" presses Pay (which marks it paid and returns to
 * the app's success URL, as Stripe does). The app still checks the session with this API before
 * crediting coins, exactly as it does with Stripe.
 */
interface FakeSession {
  id: string;
  object: "checkout.session";
  url: string;
  payment_status: "paid" | "unpaid";
  status: "open" | "complete";
  amount_total: number;
  currency: string;
  metadata: Record<string, string>;
  success_url: string;
}
async function startFakeStripe(): Promise<void> {
  const sessions = new Map<string, FakeSession>();
  const publicSession = ({ success_url, ...rest }: FakeSession) => {
    void success_url;
    return rest;
  };
  await listen(async (req, res) => {
    const url = new URL(req.url ?? "/", "http://x");
    if (req.method === "POST" && url.pathname === "/v1/checkout/sessions") {
      const form = new URLSearchParams(await readBody(req));
      const id = `cs_test_e2e_${randomBytes(8).toString("hex")}`;
      const unit = Number(form.get("line_items[0][price_data][unit_amount]") ?? 0);
      const quantity = Number(form.get("line_items[0][quantity]") ?? 1);
      const metadata: Record<string, string> = {};
      for (const [k, v] of form) {
        const m = /^metadata\[(.+)\]$/.exec(k);
        if (m) metadata[m[1]] = v;
      }
      const session: FakeSession = {
        id,
        object: "checkout.session",
        url: `http://localhost:${STRIPE_PORT}/pay/${id}`,
        payment_status: "unpaid",
        status: "open",
        amount_total: unit * quantity,
        currency: form.get("line_items[0][price_data][currency]") ?? "usd",
        metadata,
        success_url: form.get("success_url") ?? "",
      };
      sessions.set(id, session);
      return json(res, 200, publicSession(session));
    }
    const read = /^\/v1\/checkout\/sessions\/([^/]+)$/.exec(url.pathname);
    if (req.method === "GET" && read) {
      const s = sessions.get(read[1]);
      return s ? json(res, 200, publicSession(s)) : json(res, 404, { error: { type: "invalid_request_error", message: "No such checkout session" } });
    }
    const pay = /^\/pay\/([^/]+)$/.exec(url.pathname);
    if (pay) {
      const s = sessions.get(pay[1]);
      if (!s) return json(res, 404, { error: "no such session" });
      if (req.method === "POST") {
        s.payment_status = "paid";
        s.status = "complete";
        res.writeHead(303, { location: s.success_url });
        return res.end();
      }
      res.writeHead(200, { "content-type": "text/html" });
      return res.end(`<!doctype html><title>Fake checkout</title><h1>Fake checkout</h1><p>${s.amount_total / 100} ${s.currency}</p><form method="post"><button type="submit">Pay</button></form>`);
    }
    json(res, 404, { error: { type: "invalid_request_error", message: "unknown route" } });
  }, STRIPE_PORT);
}

/** Waits until something accepts connections on a local TCP port (a Redis server is not HTTP). */
async function waitForPort(port: number, ms = 30_000): Promise<void> {
  const until = Date.now() + ms;
  while (Date.now() < until) {
    const ok = await new Promise<boolean>((resolve) => {
      const sock = connect({ port, host: "127.0.0.1" }, () => {
        sock.destroy();
        resolve(true);
      });
      sock.on("error", () => resolve(false));
    });
    if (ok) return;
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`nothing is listening on port ${port}`);
}

function stopAll() {
  for (const s of servers) s.close();
  for (const c of children) killTree(c, "SIGKILL");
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
    // Admin two-factor stays on, as in production; the tests enrol admins through the real endpoints.
    MFA_ENCRYPTION_KEY: randomBytes(32).toString("hex"),
    MFA_BCRYPT_COST: "4",
    // The real email and Stripe code run against the fake APIs started below.
    RESEND_API_KEY: "re_e2e_fake_key",
    RESEND_BASE_URL: `http://127.0.0.1:${MAIL_PORT}`,
    STRIPE_SECRET_KEY: "sk_test_e2e_fake_key",
    E2E_STRIPE_API_URL: `http://localhost:${STRIPE_PORT}`,
    LOG_LEVEL: process.env.E2E_VERBOSE ? "error" : "silent",
    REDIS_URL: "",
    NODE_ENV: process.env.E2E_BUILD === "1" ? "production" : "development",
  };

  await startMailCatcher();
  await startFakeStripe();
  start("socket", "node", ["server/index.js"], { ...env, PORT: String(SOCKET_PORT), ALLOWED_ORIGINS: base });
  if (process.env.E2E_BUILD === "1") {
    await new Promise<void>((resolve, reject) => spawn("npx", ["next", "build"], { env: { ...process.env, ...env } as NodeJS.ProcessEnv, stdio: "inherit" }).on("exit", (c) => (c === 0 ? resolve() : reject(new Error("build failed")))));
    start("web", "npx", ["next", "start", "-p", String(WEB_PORT)], env);
  } else {
    start("web", "npx", ["next", "dev", "-p", String(WEB_PORT)], env);
  }
  await waitFor(`${base}/api/health`);
  await waitFor(`http://localhost:${SOCKET_PORT}/health`);

  let autoApproveUrl = "";
  if (AUTO_APPROVE) {
    if (process.env.E2E_BUILD !== "1") throw new Error("E2E_AUTO_APPROVE=1 needs E2E_BUILD=1: a second dev server cannot share the same .next folder");
    autoApproveUrl = `http://localhost:${WEB2_PORT}`;
    const redisUrl = `redis://127.0.0.1:${REDIS_PORT}`;
    // Nothing is written to disk: the queue is thrown away with the run.
    start("redis", "redis-server", ["--port", String(REDIS_PORT), "--bind", "127.0.0.1", "--save", "", "--appendonly", "no"], {});
    await waitForPort(REDIS_PORT);
    const stackEnv = { ...env, REDIS_URL: redisUrl, AUTO_APPROVE_AFTER_MS, NEXTAUTH_URL: autoApproveUrl, NEXT_PUBLIC_APP_URL: autoApproveUrl };
    start("worker", "npx", ["tsx", "src/worker/index.ts"], { ...stackEnv, WORKER_HEALTH_PORT: String(WORKER_PORT), LOG_SERVICE: "worker" });
    start("web2", "npx", ["next", "start", "-p", String(WEB2_PORT)], stackEnv);
    await waitFor(`${autoApproveUrl}/api/health`);
    await waitFor(`http://127.0.0.1:${WORKER_PORT}/health`, 120_000, true);
  }

  const code = await new Promise<number>((resolve) => {
    const pw = spawn("npx", ["playwright", "test", ...process.argv.slice(2)], {
      env: { ...process.env, E2E_BASE_URL: base, E2E_MONGODB_URI: mongoUri, E2E_SOCKET_URL: `http://localhost:${SOCKET_PORT}`, E2E_MAIL_URL: `http://127.0.0.1:${MAIL_PORT}`, E2E_STRIPE_URL: `http://127.0.0.1:${STRIPE_PORT}`, ...(AUTO_APPROVE ? { E2E_AUTO_APPROVE_URL: autoApproveUrl, E2E_AUTO_APPROVE_AFTER_MS: AUTO_APPROVE_AFTER_MS } : {}) },
      stdio: "inherit",
    });
    pw.on("exit", (c) => resolve(c ?? 1));
  });

  for (const c of children) killTree(c, "SIGTERM");
  for (const s of servers) s.close();
  await mongod.stop();
  process.exit(code);
}

main().catch((e) => {
  console.error(e);
  for (const c of children) killTree(c, "SIGTERM");
  process.exit(1);
});
