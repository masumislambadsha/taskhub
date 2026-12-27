"use client";

import { useEffect, useState, type SubmitEvent } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import axios, { isAxiosError } from "axios";
import toast from "react-hot-toast";
import { MdFingerprint, MdPhoneAndroid } from "react-icons/md";
import { verifyWithPasskey } from "@/lib/passkey-client";
import CopyButton from "@/components/CopyButton";
import { latinDigits } from "@/lib/digits";
import { useApiError } from "@/lib/use-api-error";

type State = { enrolled: boolean; setupStarted: boolean; verified: boolean; stepUpFresh: boolean; passkeys: number };
type Setup = { manualKey: string; otpauthUri: string; qrDataUrl: string };

const card = "w-full max-w-md bg-white rounded-2xl shadow-xl border border-primary/5 p-6 sm:p-8 space-y-5";
const input =
  "w-full px-4 py-3 rounded-lg border border-primary/20 bg-background focus:outline-none focus:ring-2 focus:ring-secondary text-primary tracking-widest text-center text-lg";
const button =
  "w-full bg-primary text-white py-3 rounded-lg font-bold hover:bg-primary/90 transition-colors disabled:opacity-60 flex items-center justify-center gap-2";
const quiet =
  "w-full px-3 py-2.5 rounded-lg border border-primary/20 text-sm font-semibold text-primary text-center hover:border-secondary transition-colors";

export default function SecurityClient({ demo }: { demo: boolean }) {
  const router = useRouter();
  const t = useTranslations("adminSecurity");
  const tc = useTranslations("common");
  const errorText = useApiError();
  const [state, setState] = useState<State | null>(null);
  const [setup, setSetup] = useState<Setup | null>(null);
  const [recovery, setRecovery] = useState<string[] | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (demo) return;
    axios
      .get("/api/v1/admin/mfa/status")
      .then((r) => setState(r.data))
      .catch((err) => toast.error(errorText(err)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [demo]);

  if (demo) {
    return (
      <div className={card}>
        <h1 className="font-headline text-xl font-bold text-primary">{t("title")}</h1>
        <p className="text-sm text-primary/70">{t("demoBody")}</p>
        <button className={button} onClick={() => router.push("/admin/dashboard")}>
          {t("continue")}
        </button>
      </div>
    );
  }
  if (!state) return <div className={card}>{tc("loading")}</div>;

  async function run(fn: () => Promise<void>) {
    setBusy(true);
    try {
      await fn();
    } catch (err) {
      toast.error(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  const startSetup = () => run(async () => setSetup((await axios.post("/api/v1/admin/mfa/setup")).data));

  const confirmSetup = (e: SubmitEvent) => {
    e.preventDefault();
    return run(async () => {
      const r = await axios.post("/api/v1/admin/mfa/enable", { code });
      setRecovery(r.data.recoveryCodes);
      setCode("");
    });
  };

  const verify = (e: SubmitEvent) => {
    e.preventDefault();
    return run(async () => {
      await axios.post("/api/v1/admin/mfa/verify", { code });
      router.push("/admin/dashboard");
      router.refresh();
    });
  };

  const signInWithPasskey = async () => {
    setBusy(true);
    try {
      await verifyWithPasskey();
      router.push("/admin/dashboard");
      router.refresh();
    } catch (err) {
      toast.error(isAxiosError(err) ? errorText(err) : t("passkeyCancelled"));
    } finally {
      setBusy(false);
    }
  };

  if (recovery) {
    const file = `${t("fileHeader")}\n\n${recovery.join("\n")}\n`;
    return (
      <div className={card}>
        <h1 className="font-headline text-xl font-bold text-primary">{t("recoveryTitle")}</h1>
        <p className="text-sm text-primary/70">{t("recoveryBody")}</p>
        <ul className="grid grid-cols-2 gap-2 font-mono text-sm text-primary bg-background rounded-lg p-4">
          {recovery.map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ul>
        <div className="grid grid-cols-2 gap-3">
          <CopyButton className={quiet} text={recovery.join("\n")} copy={t("copyCodes")} copied={t("copied")} />
          <a className={quiet} download="taskhub-recovery-codes.txt" href={`data:text/plain;charset=utf-8,${encodeURIComponent(file)}`}>
            {t("download")}
          </a>
        </div>
        <button
          className={button}
          onClick={() => {
            router.push("/admin/dashboard");
            router.refresh();
          }}
        >
          {t("saved")}
        </button>
      </div>
    );
  }

  if (!state.enrolled) {
    const codeForm = (
      <form onSubmit={confirmSetup} className="space-y-3">
        <label className="block space-y-1.5">
          <span className="block text-sm font-medium text-primary">{t("codeLabel")}</span>
          <input
            className={input}
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            placeholder="123456"
            value={code}
            onChange={(e) => setCode(latinDigits(e.target.value).replace(/\D/g, ""))}
          />
        </label>
        <button className={button} disabled={busy || code.length !== 6}>
          {t("confirm")}
        </button>
      </form>
    );
    // A phone may reload this page while its authenticator app is open. The key is already in the app then, so ask for its code.
    if (!setup && state.setupStarted) {
      return (
        <div className={card}>
          <h1 className="font-headline text-xl font-bold text-primary">{t("setupTitle")}</h1>
          <p className="text-sm text-primary/70">{t("startedBody")}</p>
          {codeForm}
          <div className="space-y-2 border-t border-primary/5 pt-5">
            <button className={quiet} onClick={startSetup} disabled={busy}>
              {t("startAgain")}
            </button>
            <p className="text-xs text-primary/70 text-center">{t("startAgainHint")}</p>
          </div>
        </div>
      );
    }
    return (
      <div className={card}>
        <h1 className="font-headline text-xl font-bold text-primary">{t("setupTitle")}</h1>
        <p className="text-sm text-primary/70">{t("setupBody")}</p>
        {!setup ? (
          <button className={button} onClick={startSetup} disabled={busy}>
            {t("start")}
          </button>
        ) : (
          <>
            {/* A phone cannot scan its own screen, so there the key goes to the app through a link. */}
            <div className="sm:hidden space-y-2">
              <a className={button} href={setup.otpauthUri}>
                <MdPhoneAndroid aria-hidden className="text-xl" />
                {t("openApp")}
              </a>
              <p className="text-xs text-primary/70 text-center">{t("openAppHint")}</p>
            </div>
            <p className="text-sm text-primary/70 text-center">
              <span className="sm:hidden">{t("scanOther")}</span>
              <span className="hidden sm:inline">{t("scan")}</span>
            </p>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={setup.qrDataUrl} alt={t("qrAlt")} className="mx-auto w-48 h-48" />
            <div className="text-xs text-primary/70 text-center space-y-2">
              <p>
                {t("manual")}
                <br />
                <span className="font-mono text-sm text-primary break-all">{setup.manualKey}</span>
              </p>
              <CopyButton text={setup.manualKey} copy={t("copyKey")} copied={t("copied")} />
            </div>
            {codeForm}
          </>
        )}
      </div>
    );
  }

  return (
    <form className={card} onSubmit={verify}>
      <h1 className="font-headline text-xl font-bold text-primary">{t("verifyTitle")}</h1>
      <p className="text-sm text-primary/70">{t("verifyBody")}</p>
      <input
        className={input}
        aria-label={t("verifyLabel")}
        autoComplete="one-time-code"
        maxLength={11}
        placeholder="123456"
        value={code}
        onChange={(e) => setCode(latinDigits(e.target.value.trim()))}
      />
      <button className={button} disabled={busy || !code}>
        {t("verify")}
      </button>
      {state.passkeys > 0 && (
        <button type="button" onClick={signInWithPasskey} disabled={busy} className={`${quiet} flex items-center justify-center gap-2`}>
          <MdFingerprint aria-hidden className="text-lg" />
          {t("usePasskey")}
        </button>
      )}
    </form>
  );
}
