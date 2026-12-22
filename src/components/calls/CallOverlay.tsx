"use client";

import { useEffect, useRef } from "react";
import { useTranslations } from "next-intl";
import { useSession } from "next-auth/react";
import { getRealtimeSocket } from "@/hooks/useSocket";
import { callStore, useCallView } from "@/lib/calls/call-store";

function Media({ stream, muted, className }: { stream: unknown; muted?: boolean; className?: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.srcObject = (stream as MediaStream) ?? null;
  }, [stream]);
  return <video ref={ref} autoPlay playsInline muted={muted} className={className} />;
}

/** Shows an incoming call, and the call itself: video, mute, camera and hang up. Mounted once for the whole app. */
export default function CallOverlay() {
  const t = useTranslations("calls");
  const { data: session } = useSession();
  const { state, peerName, local, remote } = useCallView();
  const userId = session?.user?.id;

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    let off: (() => void) | undefined;
    // Not immediate: the realtime client loads after the page has settled, not before its first paint.
    void getRealtimeSocket(userId, false).then((socket) => {
      if (cancelled) return;
      const onIncoming = (info: { callId: string; video: boolean; name?: string }) => callStore.receive(info, socket);
      socket.on("call:incoming", onIncoming);
      off = () => socket.off("call:incoming", onIncoming);
    });
    return () => {
      cancelled = true;
      off?.();
    };
  }, [userId]);

  if (!state) return null;
  const name = peerName ?? t("someone");
  const btn = "rounded-full px-5 py-3 text-sm font-semibold";

  if (state.phase === "ended") {
    return (
      <div role="alertdialog" aria-label={t("ended")} className="fixed inset-x-4 bottom-4 z-[110] mx-auto max-w-sm rounded-2xl bg-white p-4 shadow-2xl">
        <p className="text-sm text-primary">{t(`reason_${state.reason ?? "hangup"}`, { name })}</p>
        {state.reason === "permission_denied" && <p className="mt-1 text-xs text-primary/70">{t("permissionHelp")}</p>}
        <button type="button" onClick={() => callStore.dismiss()} className="mt-3 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white">{t("ok")}</button>
      </div>
    );
  }

  if (state.phase === "incoming") {
    return (
      <div role="alertdialog" aria-label={t("incoming", { name })} className="fixed inset-x-4 bottom-4 z-[110] mx-auto max-w-sm rounded-2xl bg-white p-5 shadow-2xl">
        <p className="font-semibold text-primary">{t(state.video ? "incomingVideo" : "incomingVoice", { name })}</p>
        <p className="mt-1 text-xs text-primary/70">{t("permissionNote")}</p>
        <div className="mt-4 flex gap-3">
          <button type="button" onClick={() => callStore.accept()} className={`${btn} bg-emerald-600 text-white`}>{t("accept")}</button>
          <button type="button" onClick={() => callStore.reject()} className={`${btn} bg-red-600 text-white`}>{t("decline")}</button>
        </div>
      </div>
    );
  }

  return (
    <div role="dialog" aria-label={t("inCall", { name })} className="fixed inset-0 z-[110] flex flex-col bg-black text-white">
      <div className="relative flex-1">
        {state.video && remote ? <Media stream={remote} className="h-full w-full object-cover" /> : <div className="flex h-full items-center justify-center text-2xl font-semibold">{name}</div>}
        {!state.video && remote && <Media stream={remote} className="hidden" />}
        {state.video && local && state.cameraOn && <Media stream={local} muted className="absolute bottom-4 right-4 h-32 w-24 rounded-lg object-cover ring-2 ring-white/40" />}
        <p className="absolute left-4 top-4 rounded bg-black/50 px-3 py-1 text-sm" role="status">
          {state.phase === "calling" ? t("calling") : state.phase === "ringing" ? t("ringing", { name }) : state.phase === "connecting" ? t("connecting") : t("connected")}
        </p>
      </div>
      <div className="flex items-center justify-center gap-3 p-4">
        <button type="button" onClick={() => callStore.toggleMute()} aria-pressed={state.muted} className={`${btn} bg-white/15`}>{state.muted ? t("unmute") : t("mute")}</button>
        {state.video && <button type="button" onClick={() => callStore.toggleCamera()} aria-pressed={!state.cameraOn} className={`${btn} bg-white/15`}>{state.cameraOn ? t("cameraOff") : t("cameraOn")}</button>}
        <button type="button" onClick={() => callStore.hangup()} className={`${btn} bg-red-600`}>{state.phase === "ringing" || state.phase === "calling" ? t("cancel") : t("hangUp")}</button>
      </div>
    </div>
  );
}
