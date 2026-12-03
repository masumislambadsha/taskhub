// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { CallSession, type CallDeps, type CallState, type PeerLike, type SignalSocket, type StreamLike } from "./call-session";

/** Two sockets joined by an in-memory server that behaves like server/lib/calls.js. */
function hub() {
  type Fn = (p: never) => void;
  const users = new Map<string, Map<string, Fn[]>>();
  let call: { id: string; caller: string; callee: string; state: string } | null = null;
  const log: string[] = [];
  const deliver = (to: string, event: string, payload: unknown) => queueMicrotask(() => users.get(to)?.get(event)?.forEach((f) => f(payload as never)));
  const socketFor = (me: string, other: string): SignalSocket => ({
    on(event, fn) { const m = users.get(me) ?? new Map(); m.set(event, [...(m.get(event) ?? []), fn]); users.set(me, m); },
    off(event, fn) { const m = users.get(me); m?.set(event, (m.get(event) ?? []).filter((f) => f !== fn)); },
    emit(event, payload, ack) {
      log.push(`${me}:${event}`);
      const p = payload as { callId?: string };
      if (event === "call:invite") {
        call = { id: "c1", caller: me, callee: other, state: "ringing" };
        ack?.({ ok: true, callId: "c1" });
        deliver(other, "call:incoming", { callId: "c1", video: (payload as { video: boolean }).video });
      } else if (call && p.callId === call.id) {
        if (event === "call:accept") { call.state = "active"; deliver(call.caller, "call:accepted", { callId: call.id }); }
        else if (event === "call:reject") deliver(call.caller, "call:rejected", { callId: call.id });
        else if (event === "call:end") deliver(me === call.caller ? call.callee : call.caller, "call:ended", { callId: call.id });
        else deliver(me === call.caller ? call.callee : call.caller, event, payload);
      }
    },
  });
  return { alice: socketFor("alice", "bob"), bob: socketFor("bob", "alice"), log, incoming: (fn: (p: { callId: string; video: boolean }) => void) => { const m = users.get("bob") ?? new Map(); m.set("call:incoming", [...(m.get("call:incoming") ?? []), fn as never]); users.set("bob", m); } };
}

const track = (kind: string) => ({ kind, enabled: true, stop: vi.fn() });
const stream = (video: boolean): StreamLike => {
  const tracks = [track("audio"), ...(video ? [track("video")] : [])];
  return { getTracks: () => tracks, getAudioTracks: () => tracks.filter((t) => t.kind === "audio"), getVideoTracks: () => tracks.filter((t) => t.kind === "video") };
};

function fakePeer(name: string, log: string[]): PeerLike & { remote: unknown; added: unknown[]; closed: boolean } {
  const pc = {
    remote: null as unknown, added: [] as unknown[], closed: false, remoteDescription: null as unknown, connectionState: "new",
    onicecandidate: null as PeerLike["onicecandidate"], ontrack: null as PeerLike["ontrack"], onconnectionstatechange: null as PeerLike["onconnectionstatechange"],
    addTrack(t: unknown) { this.added.push(t); },
    async createOffer() { return { type: "offer", sdp: `${name}-offer` }; },
    async createAnswer() { return { type: "answer", sdp: `${name}-answer` }; },
    async setLocalDescription() { log.push(`${name}:setLocal`); setTimeout(() => this.onicecandidate?.({ candidate: { candidate: `${name}-cand` } }), 0); },
    async setRemoteDescription(d: unknown) { this.remote = d; this.remoteDescription = d; log.push(`${name}:setRemote`); },
    async addIceCandidate(c: unknown) { log.push(`${name}:addIce ${(c as { candidate: string }).candidate}`); },
    close() { this.closed = true; },
  };
  return pc as never;
}

function side(name: string, socket: SignalSocket, order: string[], opts: { media?: () => Promise<StreamLike> } = {}) {
  const states: CallState[] = [];
  const peers: ReturnType<typeof fakePeer>[] = [];
  const deps: CallDeps = {
    socket,
    fetchIce: async () => ({ iceServers: [{ urls: "stun:x" }] }),
    createPeer: () => { const p = fakePeer(name, order); peers.push(p); return p; },
    getMedia: opts.media ?? (async (c) => stream(c.video)),
    onState: (s) => states.push(s),
    onRemoteStream: () => undefined,
    onLocalStream: () => undefined,
  };
  return { deps, states, peers, last: () => states[states.length - 1] };
}
const tick = () => new Promise((r) => setTimeout(r, 20));

describe("CallSession", () => {
  it("runs a whole call: invite, accept, offer, answer, ICE both ways, then hang up", async () => {
    const h = hub();
    const order: string[] = [];
    const a = side("alice", h.alice, order);
    const b = side("bob", h.bob, order);
    let bobSession!: CallSession;
    h.incoming((info) => { bobSession = CallSession.incoming(b.deps, info); });
    const aliceSession = await CallSession.outgoing(a.deps, "conv", true);
    await tick();
    expect(a.last().phase).toBe("ringing");
    expect(bobSession.current.phase).toBe("incoming");

    await bobSession.accept();
    await tick();
    // The offerer sets its local description, the answerer applies the remote offer and then answers.
    expect(order.indexOf("alice:setLocal")).toBeLessThan(order.indexOf("bob:setRemote"));
    expect(order.indexOf("bob:setRemote")).toBeLessThan(order.indexOf("bob:setLocal"));
    expect(order.indexOf("bob:setLocal")).toBeLessThan(order.indexOf("alice:setRemote"));
    expect(order.some((x) => x === "alice:addIce bob-cand")).toBe(true);
    expect(order.some((x) => x === "bob:addIce alice-cand")).toBe(true);
    expect(a.peers[0].added).toHaveLength(2); // audio and video
    expect(h.log.filter((x) => x.endsWith("call:offer"))).toEqual(["alice:call:offer"]);
    expect(h.log.filter((x) => x.endsWith("call:answer"))).toEqual(["bob:call:answer"]);

    a.peers[0].connectionState = "connected";
    a.peers[0].onconnectionstatechange?.();
    expect(aliceSession.current.phase).toBe("connected");

    aliceSession.hangup();
    await tick();
    expect(aliceSession.current).toMatchObject({ phase: "ended", reason: "hangup" });
    expect(bobSession.current).toMatchObject({ phase: "ended", reason: "hangup" });
    expect(a.peers[0].closed && b.peers[0].closed).toBe(true);
  });

  it("holds ICE candidates that arrive before the offer is applied, then adds them", async () => {
    const h = hub();
    const order: string[] = [];
    const b = side("bob", h.bob, order);
    const s = CallSession.incoming(b.deps, { callId: "c1", video: false });
    await s.accept(); // creates the peer, no remote description yet
    // A call is needed for the hub to route; emit directly on Bob's side instead.
    const bob = b.peers[0];
    const handlers = (h.bob as unknown as { on: (e: string, f: (p: never) => void) => void });
    expect(bob.remoteDescription).toBeNull();
    // Deliver an early candidate and then the offer straight to the session.
    const deliverTo = (e: string, p: unknown) => (s as unknown as { handlers: Array<[string, (p: never) => void]> }).handlers.filter(([n]) => n === e).forEach(([, f]) => f(p as never));
    deliverTo("call:ice", { callId: "c1", candidate: { candidate: "early" } });
    await tick();
    expect(order).not.toContain("bob:addIce early");
    deliverTo("call:offer", { callId: "c1", sdp: { type: "offer", sdp: "o" } });
    await tick();
    expect(order.indexOf("bob:setRemote")).toBeLessThan(order.indexOf("bob:addIce early"));
    void handlers;
  });

  it("ignores signals for another call", async () => {
    const h = hub();
    const order: string[] = [];
    const b = side("bob", h.bob, order);
    const s = CallSession.incoming(b.deps, { callId: "c1", video: false });
    await s.accept();
    const deliverTo = (e: string, p: unknown) => (s as unknown as { handlers: Array<[string, (p: never) => void]> }).handlers.filter(([n]) => n === e).forEach(([, f]) => f(p as never));
    deliverTo("call:offer", { callId: "other", sdp: { type: "offer" } });
    deliverTo("call:ended", { callId: "other" });
    await tick();
    expect(order).not.toContain("bob:setRemote");
    expect(s.current.phase).toBe("connecting");
  });

  it("a refused camera or microphone never rings the other person (caller) and rejects the call (callee)", async () => {
    const h = hub();
    const order: string[] = [];
    const denied = async () => { throw new Error("NotAllowedError"); };
    const a = side("alice", h.alice, order, { media: denied });
    const caller = await CallSession.outgoing(a.deps, "conv", true);
    expect(caller.current).toMatchObject({ phase: "ended", reason: "permission_denied" });
    expect(h.log).toEqual([]); // no invite was sent

    const b = side("bob", h.bob, order, { media: denied });
    const callee = CallSession.incoming(b.deps, { callId: "c1", video: true });
    await callee.accept();
    expect(callee.current).toMatchObject({ phase: "ended", reason: "permission_denied" });
    expect(h.log).toContain("bob:call:reject");
  });

  it("rejecting asks nothing of the camera and tells the caller", async () => {
    const h = hub();
    const order: string[] = [];
    const getMedia = vi.fn(async () => stream(true));
    const a = side("alice", h.alice, order);
    const b = side("bob", h.bob, order, { media: getMedia });
    let bobSession!: CallSession;
    h.incoming((info) => { bobSession = CallSession.incoming(b.deps, info); });
    const aliceSession = await CallSession.outgoing(a.deps, "conv", true);
    await tick();
    bobSession.reject();
    await tick();
    expect(getMedia).not.toHaveBeenCalled();
    expect(aliceSession.current).toMatchObject({ phase: "ended", reason: "rejected" });
  });

  it("maps the server's refusals: busy, unavailable and 'chat first'", async () => {
    for (const [reason, expected] of [["busy", "busy"], ["you_are_busy", "busy"], ["unavailable", "unavailable"], ["chat_first", "chat_first"], ["x", "error"]] as const) {
      const states: CallState[] = [];
      const deps: CallDeps = {
        socket: { on() {}, off() {}, emit: (_e, _p, ack) => ack?.({ ok: false, reason }) },
        fetchIce: async () => ({ iceServers: [] }), createPeer: () => fakePeer("a", []), getMedia: async (c) => stream(c.video),
        onState: (s) => states.push(s), onRemoteStream() {}, onLocalStream() {},
      };
      const s = await CallSession.outgoing(deps, "conv", false);
      expect(s.current.reason, reason).toBe(expected);
    }
  });

  it("mute and the audio-only toggle switch tracks without ending the call; the toggle does nothing on a voice call", async () => {
    const h = hub();
    const order: string[] = [];
    const a = side("alice", h.alice, order);
    const s = await CallSession.outgoing(a.deps, "conv", true);
    s.toggleMute();
    expect(s.current.muted).toBe(true);
    s.toggleCamera();
    expect(s.current.cameraOn).toBe(false);
    s.toggleCamera();
    expect(s.current.cameraOn).toBe(true);

    const voice = await CallSession.outgoing(side("alice", h.alice, order).deps, "conv", false);
    voice.toggleCamera();
    expect(voice.current.cameraOn).toBe(false);
  });

  it("hanging up stops every camera and microphone track", async () => {
    const h = hub();
    const order: string[] = [];
    const local = stream(true);
    const a = side("alice", h.alice, order, { media: async () => local });
    const s = await CallSession.outgoing(a.deps, "conv", true);
    s.hangup();
    expect(local.getTracks().every((t) => (t.stop as ReturnType<typeof vi.fn>).mock.calls.length === 1)).toBe(true);
  });
});
