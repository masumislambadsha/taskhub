"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import axios from "axios";
import { useTranslations } from "next-intl";
import toast from "react-hot-toast";
import { currentlySubscribed, disablePush, enablePush, needsHomeScreenInstall, pushSupported } from "@/lib/push-client";

const KINDS = ["chat", "approvals", "payouts", "promotions"] as const;

const noChanges = () => () => {};

/** Push notification switch (asked for only on a click) plus one switch per kind of notification. */
export default function PushSettings() {
  const t = useTranslations("push");
  const [on, setOn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [prefs, setPrefs] = useState<Record<string, boolean> | null>(null);
  // The server cannot know what this browser can do, so its page says nothing about it yet.
  const inBrowser = useSyncExternalStore(noChanges, () => true, () => false);
  const iosHint = inBrowser && needsHomeScreenInstall();
  const supported = inBrowser && pushSupported();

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
      else if (result === "denied") toast.error(t("denied"));
      else if (result === "not_configured") toast.error(t("notConfigured"));
      else toast.error(t("failed"));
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
      toast.error(t("saveFailed"));
    }
  }

  return (
    <div className="space-y-4">
      {iosHint && (
        <p className="text-xs rounded-lg bg-secondary/10 text-primary p-3">
          {t.rich("iosHint", { b: (c) => <strong>{c}</strong> })}
        </p>
      )}
      {inBrowser && !supported && !iosHint && <p className="text-xs text-primary/70">{t("unsupported")}</p>}
      <button
        type="button"
        onClick={toggle}
        disabled={busy || (!supported && !iosHint)}
        className="px-4 py-2 rounded-lg bg-primary text-white text-sm font-semibold disabled:opacity-50"
      >
        {on ? t("turnOff") : t("turnOn")}
      </button>
      {prefs && (
        <ul className="divide-y divide-primary/5">
          {KINDS.map((k) => (
            <li key={k} className="flex items-center justify-between py-2.5">
              <label htmlFor={`pref-${k}`} className="text-sm text-primary">{t(`kinds.${k}`)}</label>
              <input id={`pref-${k}`} type="checkbox" className="h-4 w-4 accent-[#004030]" checked={Boolean(prefs[k])} onChange={(e) => setPref(k, e.target.checked)} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
