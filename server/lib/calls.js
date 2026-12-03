const mongoose = require("mongoose");
const logger = require("../config/logger");
const { isParticipant, otherParticipant, isLegitimateConversation } = require("./conversations");
const Message = require("../models/Message");

const RING_MS = 30_000;
const MAX_SDP_CHARS = 20_000;
const MAX_ICE_PER_CALL = 300;
/** A call record outlives any call; it only exists so a crashed instance cannot leave a user "busy" forever. */
const CALL_TTL_SEC = 4 * 60 * 60;

const oid = (id) => new mongoose.Types.ObjectId(id);
const userKey = (id) => `call:user:${id}`;
const callKey = (id) => `call:id:${id}`;

/**
 * 1:1 voice and video call signaling (roadmap 5.9). The server only passes messages between the two people
 * and keeps the call state (ringing, active, busy, ended); the audio and video go directly between browsers,
 * or through the TURN relay, and never touch this server. Nothing is recorded.
 *
 * State lives in `kv` (Redis in production), so "busy" and "who is in this call" hold across instances. A call
 * can only be started inside a conversation where both people have already written, and only the two
 * participants can send signals for it.
 *
 *   caller: call:invite {conversationId, video} -> ack {ok, callId} | {ok:false, reason}
 *   callee: call:incoming {callId, conversationId, video, from, name}; call:accept | call:reject {callId}
 *   both:   call:offer {callId, sdp} / call:answer {callId, sdp} / call:ice {callId, candidate} / call:end {callId}
 *   server: call:accepted, call:rejected, call:busy, call:unavailable, call:missed, call:ended
 */
function createCalls({ io, kv, ringMs = RING_MS, notifyMissed, now = () => Date.now() }) {
  const timers = new Map();
  const iceCount = new Map();

  const send = (userId, event, payload) => io.to(`user:${userId}`).emit(event, payload);

  async function load(callId) {
    if (typeof callId !== "string" || callId.length > 64) return null;
    const raw = await kv.get(callKey(callId));
    return raw ? JSON.parse(raw) : null;
  }
  const save = (call) => kv.set(callKey(call.id), JSON.stringify(call), "EX", CALL_TTL_SEC);

  async function release(call) {
    clearTimeout(timers.get(call.id));
    timers.delete(call.id);
    iceCount.delete(call.id);
    await Promise.all([kv.del(userKey(call.callerId)), kv.del(userKey(call.calleeId)), kv.del(callKey(call.id))]);
  }

  async function chattedBoth(conversationId, a, b) {
    const [fromA, fromB] = await Promise.all([
      Message.exists({ conversationId, senderId: oid(a) }),
      Message.exists({ conversationId, senderId: oid(b) }),
    ]);
    return Boolean(fromA && fromB);
  }

  async function missed(call) {
    const current = await load(call.id);
    if (!current || current.state !== "ringing") return; // answered, rejected or ended in the meantime
    await release(current);
    send(current.callerId, "call:missed", { callId: current.id });
    send(current.calleeId, "call:missed", { callId: current.id });
    try {
      await notifyMissed?.(current);
    } catch (err) {
      logger.warn({ err: err.message }, "missed-call notification failed");
    }
  }

  function register(socket) {
    const me = socket.userId;
    const reply = (ack, body) => typeof ack === "function" && ack(body);

    socket.on("call:invite", async (payload, ack) => {
      try {
        const conversationId = payload && typeof payload === "object" ? payload.conversationId : undefined;
        const video = Boolean(payload && payload.video);
        if (!isParticipant(conversationId, me)) return reply(ack, { ok: false, reason: "not_participant" });
        const callee = otherParticipant(conversationId, me);
        if (!callee || callee === me) return reply(ack, { ok: false, reason: "not_participant" });
        if (!(await isLegitimateConversation(mongoose.connection.db, conversationId))) return reply(ack, { ok: false, reason: "invalid_conversation" });
        if (!(await chattedBoth(conversationId, me, callee))) return reply(ack, { ok: false, reason: "chat_first" });

        const id = `${now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
        // Both people are marked busy at once, or neither is.
        if (!(await kv.set(userKey(me), id, "NX", "EX", CALL_TTL_SEC))) return reply(ack, { ok: false, reason: "you_are_busy" });
        if (!(await kv.set(userKey(callee), id, "NX", "EX", CALL_TTL_SEC))) {
          await kv.del(userKey(me));
          send(me, "call:busy", { conversationId });
          return reply(ack, { ok: false, reason: "busy" });
        }
        if ((await io.in(`user:${callee}`).fetchSockets()).length === 0) {
          await Promise.all([kv.del(userKey(me)), kv.del(userKey(callee))]);
          const call = { id, callerId: me, calleeId: callee, conversationId, video };
          try {
            await notifyMissed?.(call);
          } catch (err) {
            logger.warn({ err: err.message }, "missed-call notification failed");
          }
          send(me, "call:unavailable", { conversationId });
          return reply(ack, { ok: false, reason: "unavailable" });
        }

        const call = { id, callerId: me, calleeId: callee, conversationId, video, state: "ringing", startedAt: now() };
        await save(call);
        timers.set(id, setTimeout(() => missed(call).catch((err) => logger.warn({ err: err.message }, "ring timeout failed")), ringMs));
        send(callee, "call:incoming", { callId: id, conversationId, video, from: me, name: socket.userName });
        reply(ack, { ok: true, callId: id });
      } catch (err) {
        logger.error({ err, userId: me }, "call invite failed");
        reply(ack, { ok: false, reason: "error" });
      }
    });

    // Loads the call and checks this socket's user is one of its two people.
    async function mine(payload, ack) {
      const call = await load(payload && typeof payload === "object" ? payload.callId : undefined);
      if (!call || (call.callerId !== me && call.calleeId !== me)) {
        reply(ack, { ok: false, reason: "no_such_call" });
        return null;
      }
      return call;
    }
    const peerOf = (call) => (call.callerId === me ? call.calleeId : call.callerId);

    socket.on("call:accept", async (payload, ack) => {
      const call = await mine(payload, ack);
      if (!call) return;
      if (call.calleeId !== me || call.state !== "ringing") return reply(ack, { ok: false, reason: "not_ringing" });
      clearTimeout(timers.get(call.id));
      call.state = "active";
      await save(call);
      send(call.callerId, "call:accepted", { callId: call.id });
      reply(ack, { ok: true });
    });

    socket.on("call:reject", async (payload, ack) => {
      const call = await mine(payload, ack);
      if (!call) return;
      if (call.calleeId !== me || call.state !== "ringing") return reply(ack, { ok: false, reason: "not_ringing" });
      await release(call);
      send(call.callerId, "call:rejected", { callId: call.id });
      reply(ack, { ok: true });
    });

    // The caller may cancel while it rings; either side may hang up an active call.
    socket.on("call:end", async (payload, ack) => {
      const call = await mine(payload, ack);
      if (!call) return;
      await release(call);
      send(peerOf(call), "call:ended", { callId: call.id, by: me });
      reply(ack, { ok: true });
    });

    const relay = (event, field, max) =>
      socket.on(event, async (payload, ack) => {
        const call = await mine(payload, ack);
        if (!call) return;
        // The offer and answer only make sense once the call is accepted; ICE can start as soon as it rings.
        if (event !== "call:ice" && call.state !== "active") return reply(ack, { ok: false, reason: "not_active" });
        const body = payload[field];
        if (body === undefined || body === null || JSON.stringify(body).length > max) return reply(ack, { ok: false, reason: "bad_signal" });
        if (event === "call:ice") {
          const n = (iceCount.get(call.id) ?? 0) + 1;
          iceCount.set(call.id, n);
          if (n > MAX_ICE_PER_CALL) return reply(ack, { ok: false, reason: "too_many" });
        }
        send(peerOf(call), event, { callId: call.id, [field]: body });
        reply(ack, { ok: true });
      });
    relay("call:offer", "sdp", MAX_SDP_CHARS);
    relay("call:answer", "sdp", MAX_SDP_CHARS);
    relay("call:ice", "candidate", 2_000);

    // Closing the last tab ends the call the user was in, so the other person is not left waiting.
    socket.on("disconnect", async () => {
      try {
        if ((await io.in(`user:${me}`).fetchSockets()).length > 0) return;
        const callId = await kv.get(userKey(me));
        const call = callId && (await load(callId));
        if (!call) {
          if (callId) await kv.del(userKey(me));
          return;
        }
        await release(call);
        send(call.callerId === me ? call.calleeId : call.callerId, "call:ended", { callId: call.id, by: me, reason: "disconnected" });
      } catch (err) {
        logger.warn({ err: err.message }, "call cleanup on disconnect failed");
      }
    });
  }

  return { register };
}

/** The missed-call notice, written the way the web app's notifications are, so it shows in the bell. */
function missedCallNotifier(db) {
  return async (call) => {
    const [callee, caller] = await Promise.all([
      db.collection("users").findOne({ _id: oid(call.calleeId) }, { projection: { email: 1, role: 1 } }),
      db.collection("users").findOne({ _id: oid(call.callerId) }, { projection: { name: 1 } }),
    ]);
    if (!callee) return;
    const at = new Date();
    await db.collection("notifications").insertOne({
      toUserId: oid(call.calleeId),
      toEmail: callee.email ?? "",
      message: `Missed ${call.video ? "video" : "voice"} call from ${caller?.name ?? "someone"}`,
      actionRoute: callee.role === "buyer" ? "/buyer/messages" : "/worker/messages",
      type: "info",
      isRead: false,
      createdAt: at,
      updatedAt: at,
    });
  };
}

module.exports = { createCalls, missedCallNotifier, RING_MS };
