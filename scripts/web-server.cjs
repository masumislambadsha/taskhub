"use strict";
/**
 * Entry point of the web image (CMD ["node", "web-server.cjs"]). It starts the Next.js standalone server (./server.js)
 * and adds a graceful shutdown:
 *
 *   SIGTERM / SIGINT -> stop accepting connections, flag the process as shutting down (/api/health/ready answers 503),
 *   let the requests that are already running finish, end idle keep-alive connections, exit 0.
 *
 * GRACEFUL_SHUTDOWN_MS (default 25000) caps the wait. When it runs out the remaining connections are destroyed and the
 * process exits 1, so a stuck request cannot hold a deploy longer than the container's stop_grace_period (keep that
 * longer than this cap).
 *
 * The Next.js server does not expose its http.Server, so http.Server.prototype.listen is wrapped to capture it.
 * NEXT_MANUAL_SIG_HANDLE=true turns Next.js's own SIGTERM handler off (it exits with 143), see
 * node_modules/next/dist/docs/app/guides/self-hosting.md. This app does not use after(), so nothing is lost.
 */
const http = require("node:http");

const DEFAULT_CAP_MS = 25_000;
/** Read by src/lib/health.ts (the readiness route) in the same process. */
const SHUTTING_DOWN_KEY = Symbol.for("taskhub.shuttingDown");

function parseCapMs(value) {
  const n = Number.parseInt(String(value ?? ""), 10);
  return Number.isFinite(n) && n >= 0 ? n : DEFAULT_CAP_MS;
}

/**
 * Tracks the listening servers and their connections and drains them on shutdown().
 * `exit` and `log` are injectable for the tests.
 */
function createDrain({ capMs = DEFAULT_CAP_MS, exit = (code) => process.exit(code), log = console.log } = {}) {
  const servers = new Set();
  const sockets = new Map(); // socket -> number of requests running on it
  let draining = false;
  let finished = false;

  function endIfIdle(socket) {
    if (draining && (sockets.get(socket) ?? 0) === 0) socket.end();
  }

  function attach(server) {
    if (servers.has(server)) return;
    servers.add(server);
    server.on("connection", (socket) => {
      sockets.set(socket, 0);
      socket.once("close", () => sockets.delete(socket));
      if (draining) socket.destroy(); // accepted in the instant before close(): nothing was read from it yet
    });
    // First listener: runs before the application sees the request.
    server.prependListener("request", (req, res) => {
      const socket = req.socket;
      sockets.set(socket, (sockets.get(socket) ?? 0) + 1);
      if (draining) res.setHeader("Connection", "close"); // a request that was already on a kept-alive connection
      res.once("close", () => {
        sockets.set(socket, Math.max(0, (sockets.get(socket) ?? 1) - 1));
        endIfIdle(socket);
      });
    });
  }

  function start(signal) {
    if (draining) return;
    draining = true;
    globalThis[SHUTTING_DOWN_KEY] = true;
    log(`${signal} received: no new connections, waiting up to ${capMs} ms for ${inFlight()} request(s)`);

    const finish = (code, why) => {
      if (finished) return;
      finished = true;
      clearTimeout(cap);
      log(why);
      exit(code);
    };
    const cap = setTimeout(() => {
      log(`graceful shutdown cap of ${capMs} ms reached with ${inFlight()} request(s) still running: destroying their connections`);
      for (const socket of sockets.keys()) socket.destroy();
      finish(1, "exiting with code 1 (forced)");
    }, capMs);

    let pending = servers.size;
    if (pending === 0) return finish(0, "nothing was listening, exiting");
    for (const server of servers) {
      // close() stops listening at once; its callback fires when every connection of the server has ended.
      server.close(() => {
        pending -= 1;
        if (pending === 0) finish(0, "all requests finished, exiting with code 0");
      });
    }
    for (const socket of sockets.keys()) endIfIdle(socket);
  }

  function inFlight() {
    let n = 0;
    for (const count of sockets.values()) n += count;
    return n;
  }

  return { attach, start, inFlight, get draining() { return draining; } };
}

/** Wraps http.Server.prototype.listen so every server that starts listening is handed to `onServer`. */
function captureServers(onServer) {
  const original = http.Server.prototype.listen;
  http.Server.prototype.listen = function patchedListen(...args) {
    onServer(this);
    return original.apply(this, args);
  };
  return () => {
    http.Server.prototype.listen = original;
  };
}

function main() {
  process.env.NEXT_MANUAL_SIG_HANDLE = "true";
  const capMs = parseCapMs(process.env.GRACEFUL_SHUTDOWN_MS);
  const drain = createDrain({ capMs, log: (line) => console.log(`[web-server] ${line}`) });
  captureServers((server) => drain.attach(server));
  process.on("SIGTERM", () => drain.start("SIGTERM"));
  process.on("SIGINT", () => drain.start("SIGINT"));
  // The standalone build writes server.js next to this file in the image.
  require("./server.js");
}

if (require.main === module) main();

module.exports = { createDrain, captureServers, parseCapMs, SHUTTING_DOWN_KEY, DEFAULT_CAP_MS };
