/**
 * `npm run test:e2e`: starts everything the browser tests need, runs them, and stops it.
 *   - an in-memory MongoDB replica set (transactions need one),
 *   - the Next.js app (production build when E2E_BUILD=1, else the dev server),
 *   - the realtime (Socket.io) server,
 *   - a fake Resend API that keeps every email in memory (the app is pointed at it with
 *     RESEND_BASE_URL, so the real email code runs and the tests read the mail from it),
 *   - a fake Stripe API for buyer top-up (the app is pointed at it with E2E_STRIPE_API_URL),
 *   - a fake bKash API and a fake SSLCommerz API (the app already reads their base URLs from
 *     BKASH_BASE_URL and SSLCOMMERZ_BASE_URL, so the real payment code runs unchanged),
 *   - a fake picture host in place of imgbb (E2E_IMGBB_API_URL), which keeps what the app stored,
 * then runs Playwright against them. No real payment gateway, email or AI service is used by default.
 * With E2E_BUILD=1 (or E2E_AUTO_APPROVE=1, which needs the production build) it also starts a second
 * stack for e2e/auto-approve.spec.ts: a Redis server, the BullMQ worker (src/worker/index.ts) and a
 * second app instance with REDIS_URL and a short AUTO_APPROVE_AFTER_MS, all on the same database.
 * The main app keeps REDIS_URL empty and the 72-hour window, so the other specs are unaffected.
 * E2E_AUTO_APPROVE=0 turns the second stack off (the spec is then skipped).
 * E2E_REAL_STRIPE=1 with E2E_STRIPE_TEST_KEY=sk_test_... uses Stripe's real test mode instead of the fake API, for
 * e2e/stripe-real.spec.ts only (the nightly workflow does this; see e2e/stripe-mode.ts). Live keys are refused.
 * E2E_REAL_BKASH=1 and E2E_REAL_SSLCOMMERZ=1 do the same with those gateways' real sandboxes, for e2e/bkash-real.spec.ts
 * and e2e/sslcommerz-real.spec.ts (see e2e/payments-mode.ts). Only the sandbox hosts are accepted.
 * Admin two-factor stays ON (the production default): the tests enrol an admin for real.
 * Extra arguments go to `playwright test` (for example `-g chat`).
 */
import { spawn, type ChildProcess } from "node:child_process";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { randomBytes } from "node:crypto";
import { connect } from "node:net";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import { maskCommands, paymentsMode, type GatewayMode } from "./payments-mode";
import { stripeMode } from "./stripe-mode";

const WEB_PORT = Number(process.env.E2E_WEB_PORT ?? 3100);
const SOCKET_PORT = Number(process.env.E2E_SOCKET_PORT ?? 3101);
const MAIL_PORT = Number(process.env.E2E_MAIL_PORT ?? WEB_PORT + 2);
const STRIPE_PORT = Number(process.env.E2E_STRIPE_PORT ?? WEB_PORT + 3);
const BKASH_PORT = Number(process.env.E2E_BKASH_PORT ?? WEB_PORT + 4);
const SSLCOMMERZ_PORT = Number(process.env.E2E_SSLCOMMERZ_PORT ?? WEB_PORT + 5);
const PICTURES_PORT = Number(process.env.E2E_PICTURES_PORT ?? WEB_PORT + 6);
const AUTO_APPROVE = process.env.E2E_AUTO_APPROVE ? process.env.E2E_AUTO_APPROVE === "1" : process.env.E2E_BUILD === "1";
const WEB2_PORT = Number(process.env.E2E_AUTO_WEB_PORT ?? WEB_PORT + 10);
const REDIS_PORT = Number(process.env.E2E_REDIS_PORT ?? WEB_PORT + 11);
const WORKER_PORT = Number(process.env.E2E_WORKER_PORT ?? WEB_PORT + 12);
/** The review window of the second stack: long enough to see a countdown, short enough for a test. */
const AUTO_APPROVE_AFTER_MS = process.env.E2E_AUTO_APPROVE_AFTER_MS ?? "90000";
const STRIPE = stripeMode(process.env); // throws before anything starts when a real run has no test key
const PAYMENTS = paymentsMode(process.env); // the same for bKash and SSLCommerz: only their sandboxes, never the live hosts
// In a workflow log the sandbox values show as ***. The secret they came in is not passed on to anything started here.
if (process.env.GITHUB_ACTIONS) for (const command of maskCommands(PAYMENTS.secrets)) console.log(command);
delete process.env.PAYMENTS_SANDBOX_ENV;
const secret = "e2e-secret-e2e-secret-e2e-secret-123456";
/** `.test` never exists on the real internet, so nothing can leave this machine. */
const PICTURE_HOST = "pictures.e2e.test";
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
/**
 * Stands in for imgbb. It answers like the real one with a public https address, on a host that does not exist
 * (PROOF_IMAGE_HOSTS lets the app accept it as a proof), and gives the stored bytes back at `/_picture?url=<address>`.
 */
async function startFakePictureHost(): Promise<void> {
  const pictures = new Map<string, { type: string; bytes: Buffer }>();
  await listen(async (req, res) => {
    const url = new URL(req.url ?? "/", "http://x");
    if (req.method === "POST" && url.pathname === "/1/upload") {
      const chunks: Buffer[] = [];
      for await (const c of req) chunks.push(c as Buffer);
      const form = await new Response(new Uint8Array(Buffer.concat(chunks)), { headers: { "content-type": req.headers["content-type"] ?? "" } }).formData();
      const image = form.get("image");
      if (form.get("key") !== "e2e-imgbb-key" || !(image instanceof File)) return json(res, 400, { error: { message: "Invalid API v1 key." } });
      const address = `https://${PICTURE_HOST}/${randomBytes(6).toString("hex")}/${image.name}`;
      pictures.set(address, { type: image.type, bytes: Buffer.from(await image.arrayBuffer()) });
      return json(res, 200, { data: { url: address }, success: true, status: 200 });
    }
    const picture = pictures.get(url.searchParams.get("url") ?? "");
    if (req.method !== "GET" || url.pathname !== "/_picture" || !picture) return json(res, 404, { error: "not found" });
    res.writeHead(200, { "content-type": picture.type });
    res.end(picture.bytes);
  }, PICTURES_PORT);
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
      // As the real API since version 2026-09-30.endive: the old name of `allowed_payment_method_types` is an error.
      if ([...form.keys()].some((k) => k.startsWith("payment_method_types"))) {
        return json(res, 400, { error: { type: "invalid_request_error", param: "payment_method_types", message: "payment_method_types is no longer supported" } });
      }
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

/**
 * A stand-in for the bKash tokenized-checkout API with what buyer top-up uses: grant a token, create a
 * payment (answers with a page where the "buyer" presses Pay or Cancel), and execute it. As with the real
 * one, execute answers Completed only after the buyer paid, and the app credits coins only on that answer.
 * Also as with the real sandbox (seen on 24 December 2026): a payment can be executed once, a second try gets
 * an error although the buyer has paid, and the Completed answer has the payer's phone number in it.
 * Payment pages and callbacks go through the app's own /api/bkash/callback.
 */
interface FakeBkashPayment {
  paymentID: string;
  amount: string;
  invoice: string;
  callbackURL: string;
  state: "initiated" | "paid" | "cancelled";
  executed?: boolean;
  trxID?: string;
}
async function startFakeBkash(): Promise<void> {
  const payments = new Map<string, FakeBkashPayment>();
  await listen(async (req, res) => {
    const url = new URL(req.url ?? "/", "http://x");
    if (req.method === "POST" && url.pathname === "/tokenized/checkout/token/grant") {
      return json(res, 200, { statusCode: "0000", statusMessage: "Successful", id_token: `e2e-bkash-token-${randomBytes(6).toString("hex")}`, token_type: "Bearer", expires_in: 3600 });
    }
    if (req.method === "POST" && url.pathname === "/tokenized/checkout/create") {
      const body = JSON.parse(await readBody(req)) as { amount: string; merchantInvoiceNumber: string; callbackURL: string };
      const paymentID = `TR${randomBytes(8).toString("hex")}`;
      payments.set(paymentID, { paymentID, amount: body.amount, invoice: body.merchantInvoiceNumber, callbackURL: body.callbackURL, state: "initiated" });
      return json(res, 200, { statusCode: "0000", statusMessage: "Successful", paymentID, bkashURL: `http://localhost:${BKASH_PORT}/pay/${paymentID}`, merchantInvoiceNumber: body.merchantInvoiceNumber });
    }
    if (req.method === "POST" && url.pathname === "/tokenized/checkout/execute") {
      const { paymentID } = JSON.parse(await readBody(req)) as { paymentID: string };
      const p = payments.get(paymentID);
      if (!p) return json(res, 200, { statusCode: "2002", statusMessage: "Invalid Payment ID" });
      if (p.executed) return json(res, 200, p.trxID ? { statusCode: "2062", statusMessage: "The payment has already been completed" } : { statusCode: "2117", statusMessage: "Payment execution already been called before" });
      p.executed = true;
      if (p.state !== "paid") return json(res, 200, { statusCode: "2056", statusMessage: "Invalid Payment State" });
      return json(res, 200, { statusCode: "0000", statusMessage: "Successful", paymentID, trxID: p.trxID, transactionStatus: "Completed", amount: p.amount, currency: "BDT", intent: "sale", merchantInvoiceNumber: p.invoice, customerMsisdn: "01000000000", payerAccount: "01000000000" });
    }
    const pay = /^\/pay\/([^/]+)$/.exec(url.pathname);
    if (pay) {
      const p = payments.get(pay[1]);
      if (!p) return json(res, 404, { error: "no such payment" });
      if (req.method === "POST") {
        const cancel = new URLSearchParams(await readBody(req)).get("action") === "cancel";
        p.state = cancel ? "cancelled" : "paid";
        if (!cancel) p.trxID = `E2E${randomBytes(5).toString("hex").toUpperCase()}`;
        res.writeHead(303, { location: `${p.callbackURL}?paymentID=${p.paymentID}&status=${cancel ? "cancel" : "success"}` });
        return res.end();
      }
      res.writeHead(200, { "content-type": "text/html" });
      return res.end(`<!doctype html><title>Fake bKash</title><h1>Fake bKash checkout</h1><p>${p.amount} BDT</p><form method="post"><button name="action" value="pay" type="submit">Confirm payment</button><button name="action" value="cancel" type="submit">Cancel payment</button></form>`);
    }
    json(res, 404, { statusCode: "9999", statusMessage: "unknown route" });
  }, BKASH_PORT);
}

/**
 * A stand-in for SSLCommerz: session init (answers with a gateway page), the validation API, and the
 * browser and server-to-server notices a real payment produces: the success redirect (a form POST from the
 * buyer's browser) and the IPN (a POST from the gateway's server, sent when the buyer pays). The app credits
 * coins only after asking the validation API about the val_id, as it does with the real one. The page is on
 * 127.0.0.1 while the app is on localhost: to a browser that is another site, as the real gateway is, so the
 * return POST comes without the app's cookies.
 */
interface FakeSslPayment {
  tranId: string;
  amount: string;
  successUrl: string;
  failUrl: string;
  cancelUrl: string;
  ipnUrl: string;
  valId?: string;
  bankTranId?: string;
}
async function startFakeSslCommerz(): Promise<void> {
  const payments = new Map<string, FakeSslPayment>();
  const byVal = new Map<string, FakeSslPayment>();
  await listen(async (req, res) => {
    const url = new URL(req.url ?? "/", "http://x");
    if (req.method === "POST" && url.pathname === "/gwprocess/v4/api.php") {
      const f = new URLSearchParams(await readBody(req));
      const tranId = f.get("tran_id") ?? "";
      payments.set(tranId, { tranId, amount: f.get("total_amount") ?? "0", successUrl: f.get("success_url") ?? "", failUrl: f.get("fail_url") ?? "", cancelUrl: f.get("cancel_url") ?? "", ipnUrl: f.get("ipn_url") ?? "" });
      return json(res, 200, { status: "SUCCESS", sessionkey: randomBytes(8).toString("hex"), GatewayPageURL: `http://127.0.0.1:${SSLCOMMERZ_PORT}/pay/${encodeURIComponent(tranId)}` });
    }
    if (req.method === "GET" && url.pathname === "/validator/api/validationserverAPI.php") {
      const p = byVal.get(url.searchParams.get("val_id") ?? "");
      if (!p) return json(res, 200, { status: "INVALID_TRANSACTION" });
      return json(res, 200, { status: "VALID", tran_id: p.tranId, val_id: p.valId, amount: p.amount, currency_type: "BDT", currency_amount: p.amount, bank_tran_id: p.bankTranId });
    }
    const pay = /^\/pay\/([^/]+)$/.exec(url.pathname);
    if (pay) {
      const p = payments.get(decodeURIComponent(pay[1]));
      if (!p) return json(res, 404, { error: "no such payment" });
      if (req.method === "POST") {
        const action = new URLSearchParams(await readBody(req)).get("action");
        const target = action === "cancel" ? p.cancelUrl : action === "fail" ? p.failUrl : p.successUrl;
        const fields: Record<string, string> = { tran_id: p.tranId, status: action === "cancel" ? "CANCELLED" : action === "fail" ? "FAILED" : "VALID", amount: p.amount, currency: "BDT" };
        if (action === "pay") {
          p.valId = `E2EVAL${randomBytes(8).toString("hex")}`;
          p.bankTranId = `E2EBANK${randomBytes(5).toString("hex")}`;
          byVal.set(p.valId, p);
          fields.val_id = p.valId;
          // The gateway's own server-to-server notice, as the real one sends when the buyer pays.
          await fetch(p.ipnUrl, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(fields).toString() }).catch(() => undefined);
        }
        const inputs = Object.entries(fields).map(([k, v]) => `<input type="hidden" name="${k}" value="${v}">`).join("");
        res.writeHead(200, { "content-type": "text/html" });
        return res.end(`<!doctype html><title>Returning</title><form id="f" method="post" action="${target}">${inputs}</form><script>document.getElementById("f").submit()</script>`);
      }
      res.writeHead(200, { "content-type": "text/html" });
      return res.end(`<!doctype html><title>Fake SSLCommerz</title><h1>Fake SSLCommerz checkout</h1><p>${p.amount} BDT</p><form method="post"><button name="action" value="pay" type="submit">Pay now</button><button name="action" value="fail" type="submit">Fail payment</button><button name="action" value="cancel" type="submit">Cancel payment</button></form>`);
    }
    json(res, 404, { status: "FAILED", failedreason: "unknown route" });
  }, SSLCOMMERZ_PORT);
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

/**
 * What the specs are told about a gateway: whether it is the real sandbox and, if so, its settings and the test buyer's
 * details. Then Playwright also must not save its own snapshot of a page that failed: that has the typed values in it.
 */
function gatewaySpecEnv(flag: string, mode: GatewayMode): Record<string, string> {
  return mode.real ? { [flag]: "1", ...mode.app, ...mode.buyer, PLAYWRIGHT_NO_COPY_PROMPT: "1" } : { [flag]: "0" };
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
    CRON_SECRET: "e2e-cron-secret", // inline-jobs.spec.ts calls the scheduler's route with it
    NEXT_PUBLIC_SOCKET_URL: `http://localhost:${SOCKET_PORT}`,
    // Admin two-factor stays on, as in production; the tests enrol admins through the real endpoints.
    MFA_ENCRYPTION_KEY: randomBytes(32).toString("hex"),
    MFA_BCRYPT_COST: "4",
    // The real email and Stripe code run against the fake APIs started below.
    RESEND_API_KEY: "re_e2e_fake_key",
    RESEND_BASE_URL: `http://127.0.0.1:${MAIL_PORT}`,
    // The fake Stripe API by default; with E2E_REAL_STRIPE=1 the real test mode (see stripe-mode.ts), and no override address.
    STRIPE_SECRET_KEY: STRIPE.real ? STRIPE.key : "sk_test_e2e_fake_key",
    ...(STRIPE.real ? {} : { E2E_STRIPE_API_URL: `http://localhost:${STRIPE_PORT}` }),
    // The fake bKash and SSLCommerz by default; with E2E_REAL_BKASH=1 or E2E_REAL_SSLCOMMERZ=1 that gateway's sandbox.
    ...(PAYMENTS.bkash.real
      ? PAYMENTS.bkash.app
      : { BKASH_BASE_URL: `http://127.0.0.1:${BKASH_PORT}`, BKASH_APP_KEY: "e2e-bkash-app-key", BKASH_APP_SECRET: "e2e-bkash-app-secret", BKASH_USERNAME: "e2e-bkash-user", BKASH_PASSWORD: "e2e-bkash-pass" }),
    ...(PAYMENTS.sslcommerz.real
      ? PAYMENTS.sslcommerz.app
      : { SSLCOMMERZ_BASE_URL: `http://127.0.0.1:${SSLCOMMERZ_PORT}`, SSLCOMMERZ_STORE_ID: "e2estore", SSLCOMMERZ_STORE_PASSWORD: "e2estore@ssl" }),
    IMGBB_API_KEY: "e2e-imgbb-key",
    E2E_IMGBB_API_URL: `http://127.0.0.1:${PICTURES_PORT}/1/upload`,
    PROOF_IMAGE_HOSTS: PICTURE_HOST,
    LOG_LEVEL: process.env.E2E_VERBOSE ? "error" : "silent",
    REDIS_URL: "",
    // As on the live site, which has no Redis either: several servers share the rate limits through the database.
    RATE_LIMIT_STORE: "database",
    NODE_ENV: process.env.E2E_BUILD === "1" ? "production" : "development",
  };

  await startMailCatcher();
  await startFakeStripe();
  await startFakePictureHost();
  await startFakeBkash();
  await startFakeSslCommerz();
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
      env: { ...process.env, E2E_BASE_URL: base, E2E_MONGODB_URI: mongoUri, E2E_SOCKET_URL: `http://localhost:${SOCKET_PORT}`, E2E_MAIL_URL: `http://127.0.0.1:${MAIL_PORT}`, E2E_STRIPE_URL: `http://127.0.0.1:${STRIPE_PORT}`, E2E_PICTURES_URL: `http://127.0.0.1:${PICTURES_PORT}`, E2E_REAL_STRIPE: STRIPE.real ? "1" : "0", ...gatewaySpecEnv("E2E_REAL_BKASH", PAYMENTS.bkash), ...gatewaySpecEnv("E2E_REAL_SSLCOMMERZ", PAYMENTS.sslcommerz), ...(AUTO_APPROVE ? { E2E_AUTO_APPROVE_URL: autoApproveUrl, E2E_AUTO_APPROVE_AFTER_MS: AUTO_APPROVE_AFTER_MS } : {}) },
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
