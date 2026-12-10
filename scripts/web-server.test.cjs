"use strict";
// Plain node tests: `npm run test:web-server` (node --test). No dependencies.
const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const net = require("node:net");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { createDrain, captureServers, parseCapMs, SHUTTING_DOWN_KEY, DEFAULT_CAP_MS } = require("./web-server.cjs");

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function get(port, urlPath, agent) {
  return new Promise((resolve, reject) => {
    const req = http.get({ host: "127.0.0.1", port, path: urlPath, agent }, (res) => {
      let body = "";
      res.on("data", (chunk) => (body += chunk));
      res.on("end", () => resolve({ status: res.statusCode, body, headers: res.headers }));
    });
    req.on("error", reject);
  });
}

/** A server like the app's: /slow answers after `delay` ms, /hang never answers, /fast answers at once. */
async function startApp(drain, delay = 400) {
  const server = http.createServer((req, res) => {
    if (req.url === "/hang") return;
    if (req.url === "/fast") return res.end("fast");
    setTimeout(() => res.end("slow-done"), delay);
  });
  drain.attach(server);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  return { server, port: server.address().port };
}

function recorder() {
  const calls = [];
  let resolveExit;
  const exited = new Promise((resolve) => (resolveExit = resolve));
  return { calls, exit: (code) => { calls.push(code); resolveExit(code); }, exited };
}

test("parseCapMs: default 25000, a number from the environment, junk falls back", () => {
  assert.equal(DEFAULT_CAP_MS, 25_000);
  assert.equal(parseCapMs(undefined), 25_000);
  assert.equal(parseCapMs(""), 25_000);
  assert.equal(parseCapMs("abc"), 25_000);
  assert.equal(parseCapMs("-5"), 25_000);
  assert.equal(parseCapMs("1500"), 1500);
});

test("a slow request that is running at SIGTERM is still answered, then the process exits 0", async () => {
  const rec = recorder();
  const drain = createDrain({ capMs: 5000, exit: rec.exit, log: () => {} });
  const { port } = await startApp(drain, 500);
  const slow = get(port, "/slow");
  await sleep(100);
  assert.equal(drain.inFlight(), 1);
  const startedAt = Date.now();
  drain.start("SIGTERM");
  assert.equal(globalThis[SHUTTING_DOWN_KEY], true);
  assert.deepEqual(rec.calls, [], "must not exit while a request runs");
  const answer = await slow;
  assert.equal(answer.status, 200);
  assert.equal(answer.body, "slow-done");
  assert.equal(await rec.exited, 0);
  assert.ok(Date.now() - startedAt >= 350, "waited for the slow request");
  assert.ok(Date.now() - startedAt < 2000, "and did not wait for the cap");
  delete globalThis[SHUTTING_DOWN_KEY];
});

test("new connections are refused as soon as shutdown starts", async () => {
  const rec = recorder();
  const drain = createDrain({ capMs: 5000, exit: rec.exit, log: () => {} });
  const { port } = await startApp(drain, 400);
  const slow = get(port, "/slow");
  await sleep(100);
  drain.start("SIGTERM");
  await assert.rejects(get(port, "/fast", false), (err) => err.code === "ECONNREFUSED");
  await new Promise((resolve) => {
    const socket = net.connect(port, "127.0.0.1");
    socket.once("error", (err) => { assert.equal(err.code, "ECONNREFUSED"); resolve(); });
    socket.once("connect", () => { socket.destroy(); assert.fail("accepted a connection while draining"); });
  });
  assert.equal((await slow).body, "slow-done");
  assert.equal(await rec.exited, 0);
  delete globalThis[SHUTTING_DOWN_KEY];
});

test("an idle keep-alive connection is closed, so the exit is not held up", async () => {
  const rec = recorder();
  const drain = createDrain({ capMs: 5000, exit: rec.exit, log: () => {} });
  const { port } = await startApp(drain);
  const agent = new http.Agent({ keepAlive: true, maxSockets: 1 });
  assert.equal((await get(port, "/fast", agent)).body, "fast");
  const startedAt = Date.now();
  drain.start("SIGINT");
  assert.equal(await rec.exited, 0);
  assert.ok(Date.now() - startedAt < 1000);
  agent.destroy();
  delete globalThis[SHUTTING_DOWN_KEY];
});

test("the cap is honoured: a request that never ends is cut off and the exit code is 1", async () => {
  const rec = recorder();
  const drain = createDrain({ capMs: 300, exit: rec.exit, log: () => {} });
  const { port } = await startApp(drain);
  const hung = get(port, "/hang").then(() => "answered", (err) => err.code);
  await sleep(100);
  const startedAt = Date.now();
  drain.start("SIGTERM");
  assert.equal(await rec.exited, 1);
  const waited = Date.now() - startedAt;
  assert.ok(waited >= 250 && waited < 1500, "waited " + waited + " ms");
  assert.match(await hung, /ECONNRESET|socket hang up/);
  delete globalThis[SHUTTING_DOWN_KEY];
});

test("a second signal does nothing and exit is called once", async () => {
  const rec = recorder();
  const drain = createDrain({ capMs: 5000, exit: rec.exit, log: () => {} });
  await startApp(drain);
  drain.start("SIGTERM");
  drain.start("SIGTERM");
  await rec.exited;
  await sleep(50);
  assert.deepEqual(rec.calls, [0]);
  delete globalThis[SHUTTING_DOWN_KEY];
});

test("captureServers hands over every server that starts listening and can be undone", async () => {
  const seen = [];
  const restore = captureServers((server) => seen.push(server));
  const server = http.createServer();
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  restore();
  const other = http.createServer();
  await new Promise((resolve) => other.listen(0, "127.0.0.1", resolve));
  assert.deepEqual(seen, [server]);
  server.close();
  other.close();
});

// ── the real wrapper as a process, in front of a stand-in for the Next.js server.js ──────────────────────────────────
function startWrapper(env = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "web-server-test-"));
  fs.copyFileSync(path.join(__dirname, "web-server.cjs"), path.join(dir, "web-server.cjs"));
  fs.writeFileSync(
    path.join(dir, "server.js"),
    `const http = require("node:http");
const server = http.createServer((req, res) => {
  if (req.url === "/hang") return;
  if (req.url === "/ready") return res.end(globalThis[Symbol.for("taskhub.shuttingDown")] ? "draining" : "ready");
  setTimeout(() => res.end("slow-done"), 700);
});
server.listen(Number(process.env.PORT), "127.0.0.1", () => console.log("listening"));
process.env.NEXT_MANUAL_SIG_HANDLE === "true" || console.log("MANUAL SIG HANDLE NOT SET");
`,
  );
  return new Promise((resolve, reject) => {
    const probe = net.createServer().listen(0, () => {
      const port = probe.address().port;
      probe.close(() => {
        const child = spawn(process.execPath, ["web-server.cjs"], { cwd: dir, env: { ...process.env, PORT: String(port), ...env } });
        let output = "";
        child.stdout.on("data", (d) => (output += d));
        child.stderr.on("data", (d) => (output += d));
        const exited = new Promise((res) => child.once("exit", (code, signal) => res({ code, signal })));
        const deadline = Date.now() + 5000;
        (async () => {
          while (!output.includes("listening")) {
            if (Date.now() > deadline) return reject(new Error("did not start: " + output));
            await sleep(25);
          }
          resolve({ child, port, exited, dir, output: () => output });
        })();
      });
    });
  });
}

test("process: SIGTERM drains the running request, refuses new ones, exits 0", async () => {
  const { child, port, exited, dir, output } = await startWrapper();
  try {
    assert.ok(!output().includes("MANUAL SIG HANDLE NOT SET"));
    assert.equal((await get(port, "/ready")).body, "ready");
    const slow = get(port, "/slow");
    await sleep(150);
    child.kill("SIGTERM");
    await sleep(150);
    await assert.rejects(get(port, "/ready", false), (err) => err.code === "ECONNREFUSED");
    assert.equal((await slow).body, "slow-done");
    assert.deepEqual(await exited, { code: 0, signal: null });
  } finally {
    child.kill("SIGKILL");
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("process: GRACEFUL_SHUTDOWN_MS caps the wait and the exit code is 1", async () => {
  const { child, port, exited, dir } = await startWrapper({ GRACEFUL_SHUTDOWN_MS: "600" });
  try {
    const hung = get(port, "/hang").then(() => "answered", (err) => err.code);
    await sleep(150);
    const startedAt = Date.now();
    child.kill("SIGTERM");
    assert.deepEqual(await exited, { code: 1, signal: null });
    const waited = Date.now() - startedAt;
    assert.ok(waited >= 500 && waited < 3000, "waited " + waited + " ms");
    assert.match(await hung, /ECONNRESET|socket hang up/);
  } finally {
    child.kill("SIGKILL");
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
