const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const express = require("express");
const { Server } = require("socket.io");
const { io: connect } = require("socket.io-client");
const { MAX_SOCKET_MESSAGE_BYTES, MAX_JSON_BODY } = require("../config/env");

test("the limits are well below the library defaults", () => {
  assert.ok(MAX_SOCKET_MESSAGE_BYTES <= 64 * 1024); // Socket.io's default is 1 MB
  assert.equal(MAX_JSON_BODY, "10kb"); // Express's default is 100 kb
});

test("the JSON body limit answers 413 to a larger body and accepts a smaller one", async () => {
  const app = express();
  app.use(express.json({ limit: MAX_JSON_BODY }));
  app.post("/x", (req, res) => res.json({ ok: true }));
  const server = app.listen(0);
  const { port } = server.address();
  const post = (body) =>
    fetch(`http://127.0.0.1:${port}/x`, { method: "POST", headers: { "content-type": "application/json" }, body });
  try {
    assert.equal((await post(JSON.stringify({ a: "x".repeat(1000) }))).status, 200);
    assert.equal((await post(JSON.stringify({ a: "x".repeat(20_000) }))).status, 413);
  } finally {
    server.close();
  }
});

test("a Socket.io message over the limit drops the connection; a small one is delivered", async () => {
  const httpServer = http.createServer();
  const io = new Server(httpServer, { maxHttpBufferSize: MAX_SOCKET_MESSAGE_BYTES });
  const received = [];
  io.on("connection", (socket) => socket.on("ping:test", (payload) => received.push(payload.length)));
  await new Promise((r) => httpServer.listen(0, r));
  const { port } = httpServer.address();
  const client = connect(`http://127.0.0.1:${port}`, { transports: ["websocket"], reconnection: false });
  try {
    await new Promise((resolve, reject) => {
      client.on("connect", resolve);
      client.on("connect_error", reject);
    });
    client.emit("ping:test", "x".repeat(1000));
    await new Promise((r) => setTimeout(r, 200));
    assert.deepEqual(received, [1000]);

    const closed = new Promise((r) => client.on("disconnect", r));
    client.emit("ping:test", "x".repeat(MAX_SOCKET_MESSAGE_BYTES + 1000));
    await closed;
    assert.deepEqual(received, [1000]); // the oversized message never reached the handler
  } finally {
    client.close();
    io.close();
    httpServer.close();
  }
});
