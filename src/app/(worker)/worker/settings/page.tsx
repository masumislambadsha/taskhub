"use client";
import { MdAccountCircle, MdLock, MdSecurity, MdVisibility, MdVisibilityOff } from 'react-icons/md';

import { useState } from "react";
import { useSession } from "next-auth/react";
import axios from "axios";
import { useTranslations } from "next-intl";
import { isSharedDemoEmail } from "@/lib/demo-accounts";
import { useApiError } from "@/lib/use-api-error";
import WithdrawalCode from "@/components/worker/WithdrawalCode";
import PushSettings from "@/components/notifications/PushSettings";
import toast from "react-hot-toast";
import { IconType } from "react-icons";

function Section({
  icon: Icon,
  title,
  subtitle,
  children,
}: {
  icon: IconType;
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) {
  return (
    <div className="bg-white rounded-xl border border-primary/5 shadow-sm overflow-hidden">
      <div className="px-4 sm:px-6 py-5 border-b border-primary/5 flex items-center gap-3">
        <Icon className="text-secondary text-xl" />
        <div>
          <h2 className="font-bold text-primary text-sm">{title}</h2>
          <p className="text-primary/70 text-xs mt-0.5">{subtitle}</p>
        </div>
      </div>
      <div className="p-4">{children}</div>
    </div>
  );
}

export default function WorkerSettingsPage() {
  const t = useTranslations("settings");
  const ts = useTranslations("status");
  const tl = useTranslations("auth.login");
  const errorText = useApiError();
  const te = useTranslations("errors");
  const { data: session } = useSession();
  const sharedDemo = isSharedDemoEmail(session?.user?.email);
  const [pwForm, setPwForm] = useState({
    currentPassword: "",
    newPassword: "",
    confirmPassword: "",
  });
  const [pwLoading, setPwLoading] = useState(false);
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pwForm.newPassword !== pwForm.confirmPassword) {
      toast.error(t("mismatch"));
      return;
    }
    if (pwForm.newPassword.length < 6) {
      toast.error(t("tooShort"));
      return;
    }
    setPwLoading(true);
    try {
      await axios.post("/api/v1/user/change-password", {
        currentPassword: pwForm.currentPassword,
        newPassword: pwForm.newPassword,
      });
      toast.success(t("updated"));
      setPwForm({ currentPassword: "", newPassword: "", confirmPassword: "" });
    } catch (err) {
      toast.error(errorText(err));
    } finally {
      setPwLoading(false);
    }
  };

  return (
    <div className="space-y-6 max-w-2xl mx-auto">
      <div>
        <h1 className="font-headline text-2xl font-bold text-primary">
          {t("title")}
        </h1>
        <p className="text-primary/70 text-sm mt-1">
          {t("subtitle")}
        </p>
      </div>

      <Section
        icon={MdAccountCircle}
        title={t("accountInfo")}
        subtitle={t("accountInfoBody")}
      >
        <div className="space-y-3">
          <div className="flex justify-between items-center py-2 border-b border-primary/5">
            <span className="text-sm text-primary/70">{t("name")}</span>
            <span className="text-sm font-semibold text-primary">
              {session?.user?.name ?? "—"}
            </span>
          </div>
          <div className="flex justify-between items-center py-2 border-b border-primary/5">
            <span className="text-sm text-primary/70">{t("email")}</span>
            <span className="text-sm font-semibold text-primary">
              {session?.user?.email ?? "—"}
            </span>
          </div>
          <div className="flex justify-between items-center py-2">
            <span className="text-sm text-primary/70">{t("role")}</span>
            <span className="text-sm font-semibold text-primary capitalize">
              {ts(session?.user?.role ?? "worker")}
            </span>
          </div>
        </div>
        {!sharedDemo && (
          <p className="text-xs text-primary/70 mt-4">
            {t("profileHintBefore")}{" "}
            <a href="/worker/profile" className="text-secondary underline">
              {t("profilePage")}
            </a>
            {t("profileHintAfter")}
          </p>
        )}
      </Section>

      <Section
        icon={MdLock}
        title={t("changePassword")}
        subtitle={t("changePasswordBody")}
      >
        {sharedDemo ? (
          <p className="text-sm text-primary/70">{te("DEMO_ACCOUNT_SHARED")}</p>
        ) : (
        <form method="post" onSubmit={handlePasswordChange} className="space-y-4">
          <div>
            <label htmlFor="settings-current-password" className="block text-xs font-bold uppercase tracking-widest text-primary/70 mb-1.5">
              {t("current")}
            </label>
            <div className="relative">
              <input
                id="settings-current-password"
                type={showCurrent ? "text" : "password"}
                value={pwForm.currentPassword}
                onChange={(e) =>
                  setPwForm((p) => ({ ...p, currentPassword: e.target.value }))
                }
                required
                className="w-full px-4 py-3 rounded-lg border border-primary/20 bg-background focus:outline-none focus:ring-2 focus:ring-secondary/30 text-sm pr-12"
                placeholder="••••••••"
              />
              <button
                type="button"
                onClick={() => setShowCurrent(!showCurrent)}
                className="absolute right-3 top-1/2 -translate-y-1/2 p-2 text-primary/70 hover:text-secondary transition-colors"
                aria-label={showCurrent ? tl("hide") : tl("show")}
              >
                {showCurrent ? (
                  <MdVisibilityOff className="text-xl" />
                ) : (
                  <MdVisibility className="text-xl" />
                )}
              </button>
            </div>
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="settings-new-password" className="block text-xs font-bold uppercase tracking-widest text-primary/70 mb-1.5">
                {t("new")}
              </label>
              <div className="relative">
                <input
                  id="settings-new-password"
                  type={showNew ? "text" : "password"}
                  value={pwForm.newPassword}
                  onChange={(e) =>
                    setPwForm((p) => ({ ...p, newPassword: e.target.value }))
                  }
                  required
                  minLength={6}
                  className="w-full px-4 py-3 rounded-lg border border-primary/20 bg-background focus:outline-none focus:ring-2 focus:ring-secondary/30 text-sm pr-12"
                  placeholder="••••••••"
                />
                <button
                  type="button"
                  onClick={() => setShowNew(!showNew)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-2 text-primary/70 hover:text-secondary transition-colors"
                  aria-label={showNew ? tl("hide") : tl("show")}
                >
                  {showNew ? (
                    <MdVisibilityOff className="text-xl" />
                  ) : (
                    <MdVisibility className="text-xl" />
                  )}
                </button>
              </div>
            </div>
            <div>
              <label htmlFor="settings-confirm-password" className="block text-xs font-bold uppercase tracking-widest text-primary/70 mb-1.5">
                {t("confirm")}
              </label>
              <div className="relative">
                <input
                  id="settings-confirm-password"
                  type={showConfirm ? "text" : "password"}
                  value={pwForm.confirmPassword}
                  onChange={(e) =>
                    setPwForm((p) => ({ ...p, confirmPassword: e.target.value }))
                  }
                  required
                  minLength={6}
                  className="w-full px-4 py-3 rounded-lg border border-primary/20 bg-background focus:outline-none focus:ring-2 focus:ring-secondary/30 text-sm pr-12"
                  placeholder="••••••••"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirm(!showConfirm)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-2 text-primary/70 hover:text-secondary transition-colors"
                  aria-label={showConfirm ? tl("hide") : tl("show")}
                >
                  {showConfirm ? (
                    <MdVisibilityOff className="text-xl" />
                  ) : (
                    <MdVisibility className="text-xl" />
                  )}
                </button>
              </div>
            </div>
          </div>
          <button
            type="submit"
            disabled={pwLoading}
            className="bg-primary text-white px-6 py-2.5 rounded-lg font-semibold text-sm hover:bg-primary/90 transition-colors disabled:opacity-60"
          >
            {pwLoading ? t("updating") : t("update")}
          </button>
        </form>
        )}
      </Section>
      {/* The demo account is shared: one visitor's code would lock out the next. */}
      {!sharedDemo && (
        <Section icon={MdSecurity} title={t("code.title")} subtitle={t("code.body")}>
          <WithdrawalCode />
        </Section>
      )}
      <Section icon={MdLock} title={t("notifications")} subtitle={t("notificationsBody")}>
        <PushSettings />
      </Section>
    </div>
  );
}
