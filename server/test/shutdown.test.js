const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const net = require("node:net");
const { Server } = require("socket.io");
const { io: connect } = require("socket.io-client");

process.env.LOG_LEVEL = "silent";
const { createShutdown, trackConnections } = require("../lib/scale");

/**
 * A client that completes the WebSocket upgrade and then never reads or answers anything again: it does not
 * reply to the server's close frame, the way a dead peer or a proxy that lost the connection behaves.
 */
function stubbornClient(port) {
  return new Promise((resolve, reject) => {
    const socket = net.connect(port, "127.0.0.1");
    socket.once("error", reject);
    let head = "";
    socket.on("data", (chunk) => {
      head += chunk.toString("latin1");
      if (head.includes("\r\n\r\n")) {
        socket.pause();
        socket.removeAllListeners("data");
        resolve(socket);
      }
    });
    socket.write(
      "GET /socket.io/?EIO=4&transport=websocket HTTP/1.1\r\nHost: localhost\r\nUpgrade: websocket\r\n" +
        "Connection: Upgrade\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\nSec-WebSocket-Version: 13\r\n\r\n",
    );
  });
}

async function startServer() {
  const httpServer = http.createServer();
  const connections = trackConnections(httpServer);
  const io = new Server(httpServer);
  await new Promise((resolve) => httpServer.listen(0, resolve));
  return { io, httpServer, connections, port: httpServer.address().port };
}

function exitRecorder() {
  let code;
  let resolveExit;
  const exited = new Promise((resolve) => (resolveExit = resolve));
  return { exit: (c) => { code = c; resolveExit(c); }, exited, get code() { return code; } };
}

test("shutdown with connected sockets exits 0 and closes every connection", async () => {
  const { io, httpServer, connections, port } = await startServer();
  const clients = [];
  for (let i = 0; i < 5; i++) {
    const c = connect(`http://127.0.0.1:${port}`, { reconnection: false });
    await new Promise((resolve) => c.once("connect", resolve));
    clients.push(c);
  }
  const rec = exitRecorder();
  const shutdown = createShutdown({ io, httpServer, connections, exit: rec.exit, timeoutMs: 5000 });
  const start = Date.now();
  await shutdown("SIGTERM");
  assert.equal(rec.code, 0);
  assert.ok(Date.now() - start < 2000, "took " + (Date.now() - start));
  await new Promise((resolve) => setTimeout(resolve, 50)); // the sockets' own close events
  assert.equal(connections.size, 0);
  for (const c of clients) assert.equal(c.connected, false);
});

test("a peer that never answers the close frame does not hold shutdown to the forced-exit timer", async () => {
  const { io, httpServer, connections, port } = await startServer();
  const stubborn = await stubbornClient(port);
  const closedByServer = new Promise((resolve) => stubborn.once("close", resolve));
  assert.equal(connections.size, 1);
  const rec = exitRecorder();
  const shutdown = createShutdown({ io, httpServer, connections, exit: rec.exit, timeoutMs: 5000, destroyAfterMs: 300 });
  const start = Date.now();
  await shutdown("SIGTERM");
  assert.equal(rec.code, 0, "exit code");
  assert.ok(Date.now() - start < 2000, "took " + (Date.now() - start));
  stubborn.resume();
  await closedByServer;
});

test("the forced-exit timer is still the backstop when a closer never returns", async () => {
  const { io, httpServer, connections } = await startServer();
  const rec = exitRecorder();
  const shutdown = createShutdown({
    io, httpServer, connections, exit: rec.exit, timeoutMs: 200,
    closers: [() => new Promise(() => {})],
  });
  const keepAlive = setTimeout(() => {}, 5000); // the backstop timer is unref'd, as in production
  void shutdown("SIGTERM");
  assert.equal(await rec.exited, 1);
  clearTimeout(keepAlive);
});

test("stops accepting connections as soon as shutdown starts", async () => {
  const { io, httpServer, connections, port } = await startServer();
  const rec = exitRecorder();
  const shutdown = createShutdown({ io, httpServer, connections, exit: rec.exit, timeoutMs: 2000 });
  await shutdown("SIGTERM");
  await new Promise((resolve) => {
    const s = net.connect(port, "127.0.0.1");
    s.once("error", (err) => { assert.equal(err.code, "ECONNREFUSED"); resolve(); });
    s.once("connect", () => { s.destroy(); assert.fail("connected after shutdown"); });
  });
});

test("the real server process exits 0 on SIGTERM with sockets connected, well before its own forced-exit timer", async () => {
  const { spawn } = require("node:child_process");
  const jwt = require("jsonwebtoken");
  const path = require("node:path");
  const SECRET = "test-secret-test-secret-test-secret-123456";
  const port = await new Promise((resolve) => {
    const probe = net.createServer().listen(0, () => { const p = probe.address().port; probe.close(() => resolve(p)); });
  });
  const child = spawn(process.execPath, ["index.js"], {
    cwd: path.join(__dirname, ".."),
    env: { ...process.env, PORT: String(port), SOCKET_JWT_SECRET: SECRET, LOG_LEVEL: "silent", REDIS_URL: "", MONGODB_URI: "mongodb://127.0.0.1:1/none" },
    stdio: "ignore",
  });
  const exited = new Promise((resolve) => child.once("exit", (code, signal) => resolve({ code, signal })));
  const clients = [];
  let stubborn;
  try {
    const deadline = Date.now() + 15000;
    for (;;) {
      try { await stubbornClient(port).then((s) => (stubborn = s)); break; } catch (err) {
        if (Date.now() > deadline) throw err;
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
    }
    for (let i = 0; i < 5; i++) {
      const token = jwt.sign({ name: "T", role: "worker" }, SECRET, {
        algorithm: "HS256", subject: `65f00000000000000000a00${i}`, issuer: "taskhub-web", audience: "taskhub-realtime", expiresIn: 600,
      });
      const c = connect(`http://127.0.0.1:${port}`, { auth: { token }, reconnection: false });
      await new Promise((resolve, reject) => { c.once("connect", resolve); c.once("connect_error", reject); });
      clients.push(c);
    }
    const start = Date.now();
    child.kill("SIGTERM");
    const result = await exited;
    assert.deepEqual(result, { code: 0, signal: null });
    assert.ok(Date.now() - start < 6000, "took " + (Date.now() - start));
  } finally {
    child.kill("SIGKILL");
    stubborn?.destroy();
    for (const c of clients) c.disconnect();
  }
});
