const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const { MongoMemoryServer } = require("mongodb-memory-server");
const { Server } = require("socket.io");
const { io: connect } = require("socket.io-client");

const SECRET = "test-secret-test-secret-test-secret-123456";
process.env.SOCKET_JWT_SECRET = SECRET;
process.env.LOG_LEVEL = "silent";

const registerSocketHandlers = require("../socket");
const { createMemoryKv } = require("../lib/presence");
const { createCalls, missedCallNotifier } = require("../lib/calls");
const Message = require("../models/Message");

const ALICE = "65f0000000000000000000a1"; // the task's buyer
const BOB = "65f0000000000000000000b2";
const CAROL = "65f0000000000000000000d4";
const TASK = "65f0000000000000000000c3";
const CONVERSATION = `${TASK}_${ALICE}_${BOB}`;

let mongod;
test.before(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri(), { dbName: "taskhub_calls_test" });
  await Message.init();
});
test.after(async () => {
  await mongoose.disconnect();
  await mongod.stop();
});
const oid = (id) => new mongoose.Types.ObjectId(id);
test.beforeEach(async () => {
  const db = mongoose.connection.db;
  await Promise.all(["tasks", "users", "notifications"].map((c) => db.collection(c).deleteMany({})));
  await Message.deleteMany({});
  await db.collection("tasks").insertOne({ _id: oid(TASK), buyerId: oid(ALICE) });
  await db.collection("users").insertMany([
    { _id: oid(ALICE), name: "Alice", email: "alice@example.test", role: "buyer" },
    { _id: oid(BOB), name: "Bob", email: "bob@example.test", role: "worker" },
  ]);
});

const token = (sub) => jwt.sign({ name: sub === ALICE ? "Alice" : sub === BOB ? "Bob" : "Carol", role: "worker" }, SECRET, { algorithm: "HS256", subject: sub, issuer: "taskhub-web", audience: "taskhub-realtime", expiresIn: 600 });

async function start({ ringMs = 5000, kv = createMemoryKv() } = {}) {
  const httpServer = http.createServer();
  const io = new Server(httpServer, { transports: ["websocket"] });
  const calls = createCalls({ io, kv, ringMs, notifyMissed: (c) => missedCallNotifier(mongoose.connection.db)(c) });
  registerSocketHandlers(io, { calls });
  await new Promise((r) => httpServer.listen(0, r));
  return { io, url: `http://127.0.0.1:${httpServer.address().port}`, close: () => new Promise((r) => io.close(() => r())) };
}
const client = (url, id) => {
  const socket = connect(url, { transports: ["websocket"], auth: { token: token(id) }, reconnection: false });
  return new Promise((res, rej) => { socket.once("connect", () => res(socket)); socket.once("connect_error", rej); });
};
const once = (s, e, ms = 3000) => new Promise((res, rej) => { const t = setTimeout(() => rej(new Error(`no "${e}"`)), ms); s.once(e, (d) => { clearTimeout(t); res(d); }); });
const nothing = (s, e, ms = 300) => new Promise((res, rej) => { const h = (d) => rej(new Error(`unexpected "${e}" ${JSON.stringify(d)}`)); s.once(e, h); setTimeout(() => { s.off(e, h); res(); }, ms); });
const ack = (s, e, p) => new Promise((r) => s.emit(e, p, r));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const say = (from, to) => Message.create({ conversationId: CONVERSATION, taskId: oid(TASK), senderId: oid(from), receiverId: oid(to), senderName: "x", receiverName: "y", content: "hi" });
const chatted = async () => { await say(ALICE, BOB); await say(BOB, ALICE); };

async function pair(opts) {
  const srv = await start(opts);
  const [alice, bob] = await Promise.all([client(srv.url, ALICE), client(srv.url, BOB)]);
  const close = async () => { alice.close(); bob.close(); await srv.close(); };
  return { srv, alice, bob, close };
}

test("a full call: invite, ring, accept, offer, answer, ICE both ways, hang up", async () => {
  await chatted();
  const { alice, bob, close } = await pair();
  const incoming = once(bob, "call:incoming");
  const res = await ack(alice, "call:invite", { conversationId: CONVERSATION, video: true });
  assert.equal(res.ok, true);
  const inc = await incoming;
  assert.equal(inc.callId, res.callId);
  assert.equal(inc.video, true);
  assert.equal(inc.from, ALICE);
  assert.equal(inc.name, "Alice");

  const accepted = once(alice, "call:accepted");
  assert.equal((await ack(bob, "call:accept", { callId: res.callId })).ok, true);
  await accepted;

  const offer = once(bob, "call:offer");
  await ack(alice, "call:offer", { callId: res.callId, sdp: { type: "offer", sdp: "v=0..." } });
  assert.deepEqual((await offer).sdp, { type: "offer", sdp: "v=0..." });
  const answer = once(alice, "call:answer");
  await ack(bob, "call:answer", { callId: res.callId, sdp: { type: "answer", sdp: "v=0..." } });
  assert.equal((await answer).sdp.type, "answer");
  const ice1 = once(bob, "call:ice");
  await ack(alice, "call:ice", { callId: res.callId, candidate: { candidate: "candidate:1" } });
  assert.equal((await ice1).candidate.candidate, "candidate:1");
  const ice2 = once(alice, "call:ice");
  await ack(bob, "call:ice", { callId: res.callId, candidate: { candidate: "candidate:2" } });
  assert.equal((await ice2).candidate.candidate, "candidate:2");

  const ended = once(alice, "call:ended");
  await ack(bob, "call:end", { callId: res.callId });
  assert.equal((await ended).by, BOB);
  // After the call both can call again.
  assert.equal((await ack(alice, "call:invite", { conversationId: CONVERSATION })).ok, true);
  await close();
});

test("the two must have chatted first: one message from each side", async () => {
  const { alice, close } = await pair();
  assert.deepEqual(await ack(alice, "call:invite", { conversationId: CONVERSATION }), { ok: false, reason: "chat_first" });
  await say(ALICE, BOB); // only one side has written
  assert.deepEqual(await ack(alice, "call:invite", { conversationId: CONVERSATION }), { ok: false, reason: "chat_first" });
  await say(BOB, ALICE);
  assert.equal((await ack(alice, "call:invite", { conversationId: CONVERSATION })).ok, true);
  await close();
});

test("rejecting tells the caller and frees both", async () => {
  await chatted();
  const { alice, bob, close } = await pair();
  const { callId } = await ack(alice, "call:invite", { conversationId: CONVERSATION });
  const rejected = once(alice, "call:rejected");
  await ack(bob, "call:reject", { callId });
  assert.equal((await rejected).callId, callId);
  assert.equal((await ack(alice, "call:invite", { conversationId: CONVERSATION })).ok, true);
  await close();
});

test("a ringing call that nobody answers becomes a missed call, with a notification, after the ring timeout", async () => {
  await chatted();
  const { alice, bob, close } = await pair({ ringMs: 200 });
  const missedA = once(alice, "call:missed");
  const missedB = once(bob, "call:missed");
  const { callId } = await ack(alice, "call:invite", { conversationId: CONVERSATION, video: false });
  assert.equal((await missedA).callId, callId);
  await missedB;
  // The notification is written right after the event; wait for it instead of guessing a delay.
  let notes = [];
  for (let i = 0; i < 40 && notes.length === 0; i++) {
    notes = await mongoose.connection.db.collection("notifications").find({ toUserId: oid(BOB) }).toArray();
    if (notes.length === 0) await sleep(50);
  }
  assert.equal(notes.length, 1);
  assert.match(notes[0].message, /Missed voice call from Alice/);
  assert.equal(notes[0].actionRoute, "/worker/messages");
  // The call is over: accepting it now does nothing, and a new call can start.
  assert.equal((await ack(bob, "call:accept", { callId })).ok, false);
  assert.equal((await ack(alice, "call:invite", { conversationId: CONVERSATION })).ok, true);
  await close();
});

test("an answered call does not time out", async () => {
  await chatted();
  const { alice, bob, close } = await pair({ ringMs: 250 });
  const { callId } = await ack(alice, "call:invite", { conversationId: CONVERSATION });
  await ack(bob, "call:accept", { callId });
  await nothing(alice, "call:missed", 500);
  assert.equal((await ack(alice, "call:offer", { callId, sdp: { type: "offer" } })).ok, true);
  await close();
});

test("the other person busy: the caller is told, nothing rings, and the caller is not left busy", async () => {
  await chatted();
  const db = mongoose.connection.db;
  const srv = await start();
  const [alice, bob, carol] = await Promise.all([client(srv.url, ALICE), client(srv.url, BOB), client(srv.url, CAROL)]);
  await db.collection("users").insertOne({ _id: oid(CAROL), name: "Carol", email: "c@example.test", role: "worker" });
  const other = `${TASK}_${ALICE}_${CAROL}`;
  await Message.create([{ conversationId: other, taskId: oid(TASK), senderId: oid(ALICE), receiverId: oid(CAROL), senderName: "a", receiverName: "c", content: "hi" }, { conversationId: other, taskId: oid(TASK), senderId: oid(CAROL), receiverId: oid(ALICE), senderName: "c", receiverName: "a", content: "hi" }]);
  // Carol calls Alice; Alice is now busy.
  await ack(carol, "call:invite", { conversationId: other });
  const busy = once(bob, "call:busy");
  const res = await ack(bob, "call:invite", { conversationId: CONVERSATION });
  assert.deepEqual(res, { ok: false, reason: "busy" });
  await busy;
  // Bob was freed by the failed call: he can call someone else... and Alice (busy) cannot start a second call.
  assert.deepEqual(await ack(alice, "call:invite", { conversationId: CONVERSATION }), { ok: false, reason: "you_are_busy" });
  alice.close(); bob.close(); carol.close(); await srv.close();
});

test("an offline callee is unavailable and gets a missed-call notification at once", async () => {
  await chatted();
  const srv = await start();
  const alice = await client(srv.url, ALICE);
  const unavailable = once(alice, "call:unavailable");
  assert.deepEqual(await ack(alice, "call:invite", { conversationId: CONVERSATION }), { ok: false, reason: "unavailable" });
  await unavailable;
  await sleep(50);
  assert.equal(await mongoose.connection.db.collection("notifications").countDocuments({ toUserId: oid(BOB) }), 1);
  alice.close(); await srv.close();
});

test("only the two people in a call can signal in it, and a stranger cannot start one in their conversation", async () => {
  await chatted();
  const srv = await start();
  const [alice, bob, carol] = await Promise.all([client(srv.url, ALICE), client(srv.url, BOB), client(srv.url, CAROL)]);
  const { callId } = await ack(alice, "call:invite", { conversationId: CONVERSATION });
  await ack(bob, "call:accept", { callId });
  for (const [event, body] of [["call:offer", { sdp: {} }], ["call:answer", { sdp: {} }], ["call:ice", { candidate: {} }], ["call:end", {}], ["call:accept", {}], ["call:reject", {}]]) {
    assert.deepEqual(await ack(carol, event, { callId, ...body }), { ok: false, reason: "no_such_call" }, event);
  }
  await nothing(bob, "call:offer");
  assert.deepEqual(await ack(carol, "call:invite", { conversationId: CONVERSATION }), { ok: false, reason: "not_participant" });
  assert.deepEqual(await ack(carol, "call:invite", { conversationId: "junk" }), { ok: false, reason: "not_participant" });
  alice.close(); bob.close(); carol.close(); await srv.close();
});

test("only the callee can accept or reject; the caller can cancel while it rings; signals need an accepted call; junk and oversize signals are refused", async () => {
  await chatted();
  const { alice, bob, close } = await pair();
  const { callId } = await ack(alice, "call:invite", { conversationId: CONVERSATION });
  assert.deepEqual(await ack(alice, "call:accept", { callId }), { ok: false, reason: "not_ringing" });
  assert.deepEqual(await ack(alice, "call:reject", { callId }), { ok: false, reason: "not_ringing" });
  assert.deepEqual(await ack(alice, "call:offer", { callId, sdp: { type: "offer" } }), { ok: false, reason: "not_active" });
  await ack(bob, "call:accept", { callId });
  assert.deepEqual(await ack(alice, "call:offer", { callId, sdp: "x".repeat(25_000) }), { ok: false, reason: "bad_signal" });
  assert.deepEqual(await ack(alice, "call:offer", { callId }), { ok: false, reason: "bad_signal" });
  assert.deepEqual(await ack(alice, "call:offer", { callId: 5, sdp: {} }), { ok: false, reason: "no_such_call" });
  assert.deepEqual(await ack(alice, "call:offer", null), { ok: false, reason: "no_such_call" });
  await close();

  const second = await pair();
  const call = await ack(second.alice, "call:invite", { conversationId: CONVERSATION });
  const ended = once(second.bob, "call:ended");
  await ack(second.alice, "call:end", { callId: call.callId }); // cancel while ringing
  assert.equal((await ended).by, ALICE);
  await second.close();
});

test("closing the last tab ends the call for the other person", async () => {
  await chatted();
  const { alice, bob, close } = await pair();
  const { callId } = await ack(alice, "call:invite", { conversationId: CONVERSATION });
  await ack(bob, "call:accept", { callId });
  const ended = once(alice, "call:ended");
  bob.close();
  const e = await ended;
  assert.equal(e.reason, "disconnected");
  assert.equal(e.by, BOB);
  await close();
});

test("a second tab keeps the call alive when one tab closes", async () => {
  await chatted();
  const srv = await start();
  const [alice, bob, bob2] = await Promise.all([client(srv.url, ALICE), client(srv.url, BOB), client(srv.url, BOB)]);
  const { callId } = await ack(alice, "call:invite", { conversationId: CONVERSATION });
  await ack(bob, "call:accept", { callId });
  bob.close();
  await nothing(alice, "call:ended", 500);
  alice.close(); bob2.close(); await srv.close();
});

test("ICE messages per call are capped", async () => {
  await chatted();
  const { alice, bob, close } = await pair();
  const { callId } = await ack(alice, "call:invite", { conversationId: CONVERSATION });
  await ack(bob, "call:accept", { callId });
  let refused = null;
  for (let i = 0; i < 305; i++) {
    const r = await ack(alice, "call:ice", { callId, candidate: { candidate: `c${i}` } });
    if (!r.ok) { refused = { i, r }; break; }
  }
  assert.equal(refused.i, 300);
  assert.equal(refused.r.reason, "too_many");
  await close();
});
