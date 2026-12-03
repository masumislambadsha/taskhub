/**
 * One 1:1 call in the browser (roadmap 5.9), kept free of React so its order of steps can be tested with fakes.
 * Signaling goes through the realtime socket; audio and video go straight to the other browser, or through the
 * TURN relay when no direct path exists. Nothing is recorded or sent to the server.
 */
export type CallPhase = "calling" | "ringing" | "incoming" | "connecting" | "connected" | "ended";
export type EndReason = "hangup" | "rejected" | "busy" | "missed" | "unavailable" | "chat_first" | "permission_denied" | "failed" | "disconnected" | "error";

export interface CallState {
  phase: CallPhase;
  reason?: EndReason;
  video: boolean;
  /** The camera is on (a video call can be turned into audio only and back). */
  cameraOn: boolean;
  muted: boolean;
}

export interface SignalSocket {
  emit(event: string, payload: unknown, ack?: (res: { ok: boolean; reason?: string; callId?: string }) => void): void;
  on(event: string, fn: (payload: never) => void): void;
  off(event: string, fn: (payload: never) => void): void;
}
export interface MediaTrackLike { kind: string; enabled: boolean; stop(): void }
export interface StreamLike { getTracks(): MediaTrackLike[]; getAudioTracks(): MediaTrackLike[]; getVideoTracks(): MediaTrackLike[] }
export interface PeerLike {
  addTrack(track: MediaTrackLike, stream: StreamLike): unknown;
  createOffer(): Promise<{ type: string; sdp?: string }>;
  createAnswer(): Promise<{ type: string; sdp?: string }>;
  setLocalDescription(d: { type: string; sdp?: string }): Promise<void>;
  setRemoteDescription(d: { type: string; sdp?: string }): Promise<void>;
  addIceCandidate(c: unknown): Promise<void>;
  close(): void;
  remoteDescription: unknown;
  onicecandidate: ((e: { candidate: unknown | null }) => void) | null;
  ontrack: ((e: { streams: StreamLike[] }) => void) | null;
  onconnectionstatechange: (() => void) | null;
  connectionState: string;
}
export interface CallDeps {
  socket: SignalSocket;
  /** Short-lived STUN and TURN servers from the web app. */
  fetchIce(): Promise<{ iceServers: unknown[] }>;
  createPeer(config: { iceServers: unknown[] }): PeerLike;
  getMedia(constraints: { audio: boolean; video: boolean }): Promise<StreamLike>;
  onState(state: CallState): void;
  onRemoteStream(stream: StreamLike): void;
  onLocalStream(stream: StreamLike): void;
}

export class CallSession {
  private state: CallState;
  private callId: string | null = null;
  private pc: PeerLike | null = null;
  private local: StreamLike | null = null;
  private queued: unknown[] = [];
  private ended = false;
  private handlers: Array<[string, (p: never) => void]> = [];

  private constructor(private deps: CallDeps, video: boolean, phase: CallPhase) {
    this.state = { phase, video, cameraOn: video, muted: false };
    this.deps.onState(this.state);
  }

  /** Start a call: ask the server to ring the other person. */
  static async outgoing(deps: CallDeps, conversationId: string, video: boolean): Promise<CallSession> {
    const s = new CallSession(deps, video, "calling");
    s.listen();
    // Permission first, so a refusal never rings the other person.
    try {
      s.local = await deps.getMedia({ audio: true, video });
      deps.onLocalStream(s.local);
    } catch {
      s.finish("permission_denied");
      return s;
    }
    deps.socket.emit("call:invite", { conversationId, video }, (res) => {
      if (s.ended) return;
      if (res.ok && res.callId) {
        s.callId = res.callId;
        s.set({ phase: "ringing" });
      } else {
        s.finish(res.reason === "busy" || res.reason === "you_are_busy" ? "busy" : res.reason === "unavailable" ? "unavailable" : res.reason === "chat_first" ? "chat_first" : "error");
      }
    });
    return s;
  }

  /** A call came in. `accept()` asks for the camera and microphone; `reject()` does not. */
  static incoming(deps: CallDeps, info: { callId: string; video: boolean }): CallSession {
    const s = new CallSession(deps, info.video, "incoming");
    s.callId = info.callId;
    s.listen();
    return s;
  }

  get current(): CallState {
    return this.state;
  }

  private set(patch: Partial<CallState>) {
    this.state = { ...this.state, ...patch };
    this.deps.onState(this.state);
  }

  private on<T>(event: string, fn: (p: T) => void) {
    const h = fn as (p: never) => void;
    this.deps.socket.on(event, h);
    this.handlers.push([event, h]);
  }
  private mine = (p: { callId?: string }) => !this.ended && this.callId !== null && p?.callId === this.callId;

  private listen() {
    this.on("call:accepted", async (p: { callId: string }) => {
      if (!this.mine(p)) return;
      this.set({ phase: "connecting" });
      try {
        await this.startPeer();
        const offer = await this.pc!.createOffer();
        await this.pc!.setLocalDescription(offer);
        this.deps.socket.emit("call:offer", { callId: this.callId, sdp: offer });
      } catch {
        this.finish("failed", true);
      }
    });
    this.on("call:offer", async (p: { callId: string; sdp: { type: string; sdp?: string } }) => {
      if (!this.mine(p) || !this.pc) return;
      try {
        await this.pc.setRemoteDescription(p.sdp);
        await this.flush();
        const answer = await this.pc.createAnswer();
        await this.pc.setLocalDescription(answer);
        this.deps.socket.emit("call:answer", { callId: this.callId, sdp: answer });
      } catch {
        this.finish("failed", true);
      }
    });
    this.on("call:answer", async (p: { callId: string; sdp: { type: string; sdp?: string } }) => {
      if (!this.mine(p) || !this.pc) return;
      try {
        await this.pc.setRemoteDescription(p.sdp);
        await this.flush();
      } catch {
        this.finish("failed", true);
      }
    });
    this.on("call:ice", async (p: { callId: string; candidate: unknown }) => {
      if (!this.mine(p)) return;
      // A candidate can arrive before the offer or answer has been applied; it waits until it can be used.
      if (!this.pc || !this.pc.remoteDescription) this.queued.push(p.candidate);
      else await this.pc.addIceCandidate(p.candidate).catch(() => undefined);
    });
    this.on("call:rejected", (p: { callId: string }) => this.mine(p) && this.finish("rejected"));
    this.on("call:missed", (p: { callId: string }) => this.mine(p) && this.finish("missed"));
    this.on("call:ended", (p: { callId: string; reason?: string }) => this.mine(p) && this.finish(p.reason === "disconnected" ? "disconnected" : "hangup"));
    this.on("call:busy", () => undefined);
  }

  private async flush() {
    const pending = this.queued.splice(0);
    for (const c of pending) await this.pc!.addIceCandidate(c).catch(() => undefined);
  }

  private async startPeer() {
    const { iceServers } = await this.deps.fetchIce();
    const pc = this.deps.createPeer({ iceServers });
    this.pc = pc;
    for (const track of this.local!.getTracks()) pc.addTrack(track, this.local!);
    pc.onicecandidate = (e) => {
      if (e.candidate) this.deps.socket.emit("call:ice", { callId: this.callId, candidate: e.candidate });
    };
    pc.ontrack = (e) => this.deps.onRemoteStream(e.streams[0]);
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === "connected") this.set({ phase: "connected" });
      else if (pc.connectionState === "failed") this.finish("failed", true);
    };
  }

  /** The person answers. Permission is asked here; a refusal rejects the call instead of leaving it ringing. */
  async accept() {
    if (this.state.phase !== "incoming") return;
    try {
      this.local = await this.deps.getMedia({ audio: true, video: this.state.video });
      this.deps.onLocalStream(this.local);
    } catch {
      this.deps.socket.emit("call:reject", { callId: this.callId });
      this.finish("permission_denied");
      return;
    }
    try {
      this.set({ phase: "connecting" });
      await this.startPeer();
      this.deps.socket.emit("call:accept", { callId: this.callId });
    } catch {
      this.finish("failed", true);
    }
  }

  reject() {
    if (this.state.phase !== "incoming") return;
    this.deps.socket.emit("call:reject", { callId: this.callId });
    this.finish("rejected");
  }

  toggleMute() {
    const muted = !this.state.muted;
    this.local?.getAudioTracks().forEach((t) => (t.enabled = !muted));
    this.set({ muted });
  }

  /** Audio only toggle: turns the camera track off or on without renegotiating. */
  toggleCamera() {
    if (!this.state.video) return;
    const cameraOn = !this.state.cameraOn;
    this.local?.getVideoTracks().forEach((t) => (t.enabled = cameraOn));
    this.set({ cameraOn });
  }

  hangup() {
    if (this.ended) return;
    if (this.callId) this.deps.socket.emit("call:end", { callId: this.callId });
    this.finish("hangup");
  }

  private finish(reason: EndReason, tellPeer = false) {
    if (this.ended) return;
    if (tellPeer && this.callId) this.deps.socket.emit("call:end", { callId: this.callId });
    this.ended = true;
    for (const [e, h] of this.handlers) this.deps.socket.off(e, h);
    this.handlers = [];
    this.local?.getTracks().forEach((t) => t.stop());
    this.pc?.close();
    this.pc = null;
    this.set({ phase: "ended", reason });
  }
}
