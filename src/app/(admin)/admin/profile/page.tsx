"use client";
import {
  MdAccountCircle,
  MdCheck,
  MdEdit,
  MdGroup,
  MdRefresh,
  MdToll,
  MdUpload,
  MdVerified,
} from "react-icons/md";

import { useState, useRef, useEffect } from "react";
import { useSession } from "next-auth/react";
import { isDemoAdmin } from "@/lib/roles";
import { useLocale, useTranslations } from "next-intl";
import { saveProfile } from "@/lib/save-profile";
import { IMAGE_ACCEPT } from "@/lib/upload-limits";
import { useApiError } from "@/lib/use-api-error";
import { formatNumber } from "@/lib/format";
import type { Locale } from "@/i18n/config";
import Passkeys from "@/components/admin/Passkeys";

export default function AdminProfilePage() {
  const t = useTranslations("adminProfile");
  const tStatus = useTranslations("status");
  const errorText = useApiError();
  const locale = useLocale() as Locale;
  const n = (v: number) => formatNumber(v, locale);
  const { data: session, update } = useSession();
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [about, setAbout] = useState("");
  const [stats, setStats] = useState({
    users: 0,
    pendingWithdrawals: 0,
    coinsInCirculation: 0,
  });
  const nameRef = useRef<HTMLInputElement>(null);
  const aboutRef = useRef<HTMLTextAreaElement>(null);

  const displayImage = previewUrl ?? session?.user?.image ?? null;

  useEffect(() => {
    fetch("/api/v1/user/profile")
      .then((r) => r.json())
      .then((d) => setAbout(d.about ?? ""))
      .catch(() => {});
    fetch("/api/v1/admin/stats")
      .then((r) => r.json())
      .then((d) =>
        setStats({
          users: (d.totalWorkers ?? 0) + (d.totalBuyers ?? 0),
          pendingWithdrawals: d.pendingWithdrawals ?? 0,
          coinsInCirculation: d.totalCoins ?? 0,
        }),
      )
      .catch(() => {});
  }, []);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
  };

  const handleSave = async () => {
    setError(null);
    setSaving(true);
    try {
      const photo = await saveProfile({ name: nameRef.current?.value ?? session?.user?.name, about: aboutRef.current?.value ?? about }, selectedFile);
      if (photo) setPreviewUrl(photo);
      // The name and the photo at the top of the page come from the session.
      await update();
      setAbout(aboutRef.current?.value ?? about);
      setSaved(true);
      setEditing(false);
      setSelectedFile(null);
      setTimeout(() => setSaved(false), 2000);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="bg-white rounded-2xl border border-primary/5 shadow-sm overflow-hidden">
        <div className="h-24 bg-primary relative">
          <div className="absolute -bottom-10 left-6 sm:left-8">
            {displayImage ? (
              <img
                src={displayImage}
                alt={t("photoAlt")}
                className="w-20 h-20 rounded-2xl object-cover border-4 border-white shadow-md"
              />
            ) : (
              <div className="w-20 h-20 rounded-2xl bg-secondary/20 border-4 border-white shadow-md flex items-center justify-center">
                <MdAccountCircle className="text-3xl text-primary/30" />
              </div>
            )}
          </div>
        </div>

        <div className="pt-14 pb-6 px-6 sm:px-8 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="font-headline text-2xl font-extrabold text-primary tracking-tight">
                {session?.user?.name ?? t("fallbackName")}
              </h1>
              <span className="bg-secondary/10 text-secondary px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-widest">
                {isDemoAdmin(session?.user?.role) ? tStatus("demo_admin") : t("administrator")}
              </span>
            </div>
            <p className="text-sm text-primary/70 mt-0.5">
              {session?.user?.email}
            </p>
            {about && (
              <p className="text-sm text-primary/70 mt-2 max-w-md">{about}</p>
            )}
          </div>
          {!editing && (
            <button
              onClick={() => setEditing(true)}
              disabled={isDemoAdmin(session?.user?.role)}
              title={
                isDemoAdmin(session?.user?.role)
                  ? t("readOnlyTitle")
                  : undefined
              }
              className="disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2 text-sm font-semibold text-secondary hover:underline shrink-0"
            >
              <MdEdit className="text-sm" />
              {t("editProfile")}
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-2xl border border-primary/5 shadow-sm p-5">
          <MdGroup className="text-5xl text-primary/15 mb-3 block" />
          <p className="font-headline text-2xl font-extrabold text-primary">
            {n(stats.users)}
          </p>
          <p className="text-[11px] uppercase tracking-widest text-primary/70 font-bold mt-1">
            {t("statUsers")}
          </p>
        </div>
        <div className="bg-white rounded-2xl border border-primary/5 shadow-sm p-5">
          <MdVerified className="text-5xl text-primary/15 mb-3 block" />
          <p className="font-headline text-2xl font-extrabold text-primary">
            {n(stats.pendingWithdrawals)}
          </p>
          <p className="text-[11px] uppercase tracking-widest text-primary/70 font-bold mt-1">
            {t("statPending")}
          </p>
        </div>
        <div className="col-span-2 sm:col-span-1 bg-primary rounded-2xl p-5 flex flex-col justify-between">
          <MdToll className="text-5xl text-white/15 mb-3 block" />
          <p className="font-headline text-2xl font-extrabold text-white">
            {n(stats.coinsInCirculation)}
          </p>
          <p className="text-[11px] uppercase tracking-widest text-white/70 font-bold mt-1">
            {t("statCoins")}
          </p>
        </div>
      </div>

      {editing && (
        <div className="bg-white rounded-2xl border border-primary/5 shadow-sm p-6 sm:p-8">
          <h2 className="font-headline text-lg font-extrabold text-primary mb-6">
            {t("editProfile")}
          </h2>
          {error && <p className="text-red-700 text-xs mb-4">{error}</p>}
          <div className="grid sm:grid-cols-2 gap-5">
            <div>
              <label htmlFor="admin-profile-name" className="block text-[10px] font-bold uppercase tracking-widest text-primary/70 mb-2">
                {t("fullName")}
              </label>
              <input
                id="admin-profile-name"
                ref={nameRef}
                type="text"
                defaultValue={session?.user?.name ?? ""}
                className="w-full border border-primary/10 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-secondary/30 bg-background"
              />
            </div>
            <div>
              <label htmlFor="admin-profile-email" className="block text-[10px] font-bold uppercase tracking-widest text-primary/70 mb-2">
                {t("email")}
              </label>
              <input
                id="admin-profile-email"
                type="email"
                defaultValue={session?.user?.email ?? ""}
                disabled
                className="w-full border border-primary/10 rounded-xl px-4 py-3 text-sm bg-primary/5 cursor-not-allowed text-primary/70"
              />
            </div>
            <div className="sm:col-span-2">
              <span className="block text-[10px] font-bold uppercase tracking-widest text-primary/70 mb-2">
                {t("photo")}
              </span>
              <label className="relative focus-within:ring-2 focus-within:ring-secondary flex items-center gap-2 border border-primary/15 rounded-xl px-4 py-3 text-sm bg-background cursor-pointer hover:bg-primary/5 transition-colors">
                <MdUpload className="text-secondary shrink-0" />
                <span className="text-primary/70 text-xs truncate">
                  {selectedFile ? selectedFile.name : t("uploadImage")}
                </span>
                <input
                  type="file"
                  accept={IMAGE_ACCEPT}
                  className="sr-only"
                  onChange={handleFileChange}
                />
              </label>
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="admin-profile-about" className="block text-[10px] font-bold uppercase tracking-widest text-primary/70 mb-2">
                {t("about")}
              </label>
              <textarea
                id="admin-profile-about"
                ref={aboutRef}
                rows={4}
                defaultValue={about}
                placeholder={t("aboutPlaceholder")}
                className="w-full border border-primary/10 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-secondary/30 resize-none bg-background"
              />
            </div>
          </div>
          <div className="flex items-center gap-3 mt-6 pt-5 border-t border-primary/5">
            <button
              onClick={handleSave}
              disabled={saving}
              className="flex items-center gap-2 bg-primary text-white px-5 py-2.5 rounded-xl font-semibold text-sm hover:bg-primary/90 transition-colors disabled:opacity-60"
            >
              {saving ? (
                <>
                  <MdRefresh className="text-sm animate-spin" /> {t("saving")}
                </>
              ) : saved ? (
                <>
                  <MdCheck className="text-sm" /> {t("saved")}
                </>
              ) : (
                t("save")
              )}
            </button>
            <button
              onClick={() => {
                setEditing(false);
                setSelectedFile(null);
                setPreviewUrl(null);
                setError(null);
              }}
              className="px-4 py-2.5 rounded-xl text-sm font-semibold text-primary/70 hover:bg-primary/5 transition-colors"
            >
              {t("cancel")}
            </button>
          </div>
        </div>
      )}

      {session?.user?.role === "admin" && <Passkeys />}
    </div>
  );
}