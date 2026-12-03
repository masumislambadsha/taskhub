"use client";

import { useEffect, useState } from "react";
import axios from "axios";
import toast from "react-hot-toast";
import { currentlySubscribed, disablePush, enablePush, needsHomeScreenInstall, pushSupported } from "@/lib/push-client";

const LABELS: Record<string, string> = {
  chat: "New chat messages",
  approvals: "Approvals and task updates",
  payouts: "Payments and withdrawals",
  promotions: "Offers and news",
};

/** Push notification switch (asked for only on a click) plus one switch per kind of notification. */
export default function PushSettings() {
  const [on, setOn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [prefs, setPrefs] = useState<Record<string, boolean> | null>(null);
  const [iosHint] = useState(() => needsHomeScreenInstall());
  const [supported] = useState(() => pushSupported());

  useEffect(() => {
    currentlySubscribed().then(setOn);
    axios.get("/api/v1/notification-settings").then((r) => setPrefs(r.data.prefs)).catch(() => undefined);
  }, []);

  async function toggle() {
    setBusy(true);
    try {
      if (on) {
        await disablePush();
        setOn(false);
        return;
      }
      const result = await enablePush();
      if (result === "enabled") setOn(true);
      else if (result === "denied") toast.error("Notifications are blocked in your browser settings.");
      else if (result === "not_configured") toast.error("Push notifications are not set up on this server yet.");
      else toast.error("Could not turn on notifications on this device.");
    } finally {
      setBusy(false);
    }
  }

  async function setPref(key: string, value: boolean) {
    const previous = prefs;
    setPrefs({ ...(prefs ?? {}), [key]: value });
    try {
      const r = await axios.patch("/api/v1/notification-settings", { [key]: value });
      setPrefs(r.data.prefs);
    } catch {
      setPrefs(previous);
      toast.error("Could not save that setting.");
    }
  }

  return (
    <div className="space-y-4">
      {iosHint && (
        <p className="text-xs rounded-lg bg-secondary/10 text-primary p-3">
          On iPhone and iPad, tap Share, then <strong>Add to Home Screen</strong>, open TaskHub from the home screen, and come back here to turn on notifications (iOS 16.4 or later).
        </p>
      )}
      {!supported && !iosHint && <p className="text-xs text-primary/50">This browser does not support push notifications.</p>}
      <button
        type="button"
        onClick={toggle}
        disabled={busy || (!supported && !iosHint)}
        className="px-4 py-2 rounded-lg bg-primary text-white text-sm font-semibold disabled:opacity-50"
      >
        {on ? "Turn off notifications on this device" : "Enable notifications"}
      </button>
      {prefs && (
        <ul className="divide-y divide-primary/5">
          {Object.keys(LABELS).map((k) => (
            <li key={k} className="flex items-center justify-between py-2.5">
              <label htmlFor={`pref-${k}`} className="text-sm text-primary">{LABELS[k]}</label>
              <input id={`pref-${k}`} type="checkbox" className="h-4 w-4 accent-[#004030]" checked={Boolean(prefs[k])} onChange={(e) => setPref(k, e.target.checked)} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
