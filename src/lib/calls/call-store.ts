"use client";

import { useSyncExternalStore } from "react";
import axios from "axios";
import type { Socket } from "socket.io-client";
import { getRealtimeSocket } from "@/hooks/useSocket";
import { CallSession, type CallDeps, type CallState, type StreamLike } from "./call-session";

export interface CallView {
  state: CallState | null;
  peerName: string | null;
  local: StreamLike | null;
  remote: StreamLike | null;
}

let view: CallView = { state: null, peerName: null, local: null, remote: null };
let session: CallSession | null = null;
const listeners = new Set<() => void>();
const set = (patch: Partial<CallView>) => {
  view = { ...view, ...patch };
  listeners.forEach((l) => l());
};

const browserMedia = (constraints: { audio: boolean; video: boolean }) =>
  navigator.mediaDevices.getUserMedia(constraints as MediaStreamConstraints) as unknown as Promise<StreamLike>;

function depsFor(socket: Socket): CallDeps {
  return {
    socket: socket as unknown as CallDeps["socket"],
    fetchIce: () => axios.get("/api/v1/calls/ice").then((r) => r.data),
    createPeer: (config) => new RTCPeerConnection(config as RTCConfiguration) as unknown as ReturnType<CallDeps["createPeer"]>,
    getMedia: browserMedia,
    onState: (state) => {
      set({ state });
      // An ended call stays on screen with its reason until dismissed.
      if (state.phase === "ended") session = null;
    },
    onRemoteStream: (remote) => set({ remote }),
    onLocalStream: (local) => set({ local }),
  };
}

export const callStore = {
  subscribe(l: () => void) { listeners.add(l); return () => { listeners.delete(l); }; },
  get: () => view,
  active: () => session !== null,

  async start(userId: string, conversationId: string, video: boolean, peerName: string) {
    if (session) return;
    set({ peerName, local: null, remote: null });
    const socket = await getRealtimeSocket(userId);
    if (session) return;
    session = await CallSession.outgoing(depsFor(socket), conversationId, video);
  },
  receive(info: { callId: string; video: boolean; name?: string }, socket: Socket) {
    // Already in a call: the server marked us busy, so this should not happen; ignore it if it does.
    if (session) return;
    set({ peerName: info.name ?? null, local: null, remote: null });
    session = CallSession.incoming(depsFor(socket), info);
  },
  accept: () => void session?.accept(),
  reject: () => session?.reject(),
  hangup: () => session?.hangup(),
  toggleMute: () => session?.toggleMute(),
  toggleCamera: () => session?.toggleCamera(),
  dismiss: () => set({ state: null, peerName: null, local: null, remote: null }),
};

export const useCallView = () => useSyncExternalStore(callStore.subscribe, callStore.get, () => view);
