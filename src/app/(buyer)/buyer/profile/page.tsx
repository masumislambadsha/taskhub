"use client";
import PushSettings from "@/components/notifications/PushSettings";
import {
  MdAccountCircle,
  MdAddCircle,
  MdArrowForward,
  MdCheck,
  MdEdit,
  MdGroup,
  MdRefresh,
  MdTaskAlt,
  MdToll,
  MdUpload,
} from "react-icons/md";

import { useState, useRef, useEffect } from "react";
import { useSession } from "next-auth/react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { isSharedDemoEmail } from "@/lib/demo-accounts";
import { formatNumber } from "@/lib/format";
import type { Locale } from "@/i18n/config";

export default function BuyerProfilePage() {
  const t = useTranslations("buyerProfile");
  const te = useTranslations("errors");
  const locale = useLocale() as Locale;
  const n = (v: number) => formatNumber(v, locale);
  const { data: session } = useSession();
  const sharedDemo = isSharedDemoEmail(session?.user?.email);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [about, setAbout] = useState("");
  const [stats, setStats] = useState({ tasksPosted: 0, workersHired: 0 });
  const nameRef = useRef<HTMLInputElement>(null);
  const aboutRef = useRef<HTMLTextAreaElement>(null);

  const displayImage = previewUrl ?? session?.user?.image ?? null;

  useEffect(() => {
    fetch("/api/v1/user/profile")
      .then((r) => r.json())
      .then((d) => {
        setAbout(d.about ?? "");
        setStats({
          tasksPosted: d.tasksPosted ?? 0,
          workersHired: d.workersHired ?? 0,
        });
      })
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
      let uploadedUrl: string | null = null;
      if (selectedFile) {
        const fd = new FormData();
        fd.append("image", selectedFile);
        const uploadRes = await fetch("/api/v1/uploads/imgbb", {
          method: "POST",
          body: fd,
        });
        if (!uploadRes.ok) throw new Error(t("uploadFailed"));
        uploadedUrl = (await uploadRes.json()).url;
        setPreviewUrl(uploadedUrl);
      }
      const res = await fetch("/api/v1/user/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: nameRef.current?.value ?? session?.user?.name,
          about: aboutRef.current?.value ?? about,
          ...(uploadedUrl && { image: uploadedUrl }),
        }),
      });
      if (!res.ok) throw new Error(t("saveFailed"));
      setAbout(aboutRef.current?.value ?? about);
      setSaved(true);
      setEditing(false);
      setSelectedFile(null);
      setTimeout(() => setSaved(false), 2000);
    } catch (err) {
      setError(err instanceof Error ? err.message : t("wrong"));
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
                {session?.user?.name ?? t("buyer")}
              </h1>
              <span className="bg-secondary/10 text-secondary px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-widest">
                {t("buyer")}
              </span>
            </div>
            <p className="text-sm text-primary/70 mt-0.5">
              {session?.user?.email}
            </p>
            {about && (
              <p className="text-sm text-primary/70 mt-2 max-w-md">{about}</p>
            )}
          </div>
          {sharedDemo && <p className="text-xs text-primary/70 max-w-xs">{te("DEMO_ACCOUNT_SHARED")}</p>}
          {!editing && !sharedDemo && (
            <button
              onClick={() => setEditing(true)}
              className="flex items-center gap-2 text-sm font-semibold text-secondary hover:underline shrink-0"
            >
              <MdEdit className="text-sm" />
              {t("edit")}
            </button>
          )}
        </div>
      </div>

      
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-2xl border border-primary/5 shadow-sm p-5">
          <MdTaskAlt className="text-5xl text-primary/15 mb-3 block" />
          <p className="font-headline text-2xl font-extrabold text-primary">
            {n(stats.tasksPosted)}
          </p>
          <p className="text-[11px] uppercase tracking-widest text-primary/70 font-bold mt-1">
            {t("tasksPosted")}
          </p>
        </div>
        <div className="bg-white rounded-2xl border border-primary/5 shadow-sm p-5">
          <MdToll className="text-5xl text-primary/15 mb-3 block" />
          <p className="font-headline text-2xl font-extrabold text-primary">
            {n(session?.user?.coins ?? 0)}
          </p>
          <p className="text-[11px] uppercase tracking-widest text-primary/70 font-bold mt-1">
            {t("coinBalance")}
          </p>
        </div>
        <div className="col-span-2 sm:col-span-1 bg-primary rounded-2xl p-5 flex flex-col justify-between">
          <MdGroup className="text-5xl text-white/15 mb-3 block" />
          <p className="font-headline text-2xl font-extrabold text-white">
            {n(stats.workersHired)}
          </p>
          <p className="text-[11px] uppercase tracking-widest text-white/70 font-bold mt-1">
            {t("workersHired")}
          </p>
        </div>
      </div>

      
      {editing && (
        <div className="bg-white rounded-2xl border border-primary/5 shadow-sm p-6 sm:p-8">
          <h2 className="font-headline text-lg font-extrabold text-primary mb-6">
            {t("edit")}
          </h2>
          {error && <p className="text-red-700 text-xs mb-4">{error}</p>}
          <div className="grid sm:grid-cols-2 gap-5">
            <div>
              <label htmlFor="buyer-profile-name" className="block text-[10px] font-bold uppercase tracking-widest text-primary/70 mb-2">
                {t("fullName")}
              </label>
              <input
                id="buyer-profile-name"
                ref={nameRef}
                type="text"
                defaultValue={session?.user?.name ?? ""}
                className="w-full border border-primary/10 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-secondary/30 bg-background"
              />
            </div>
            <div>
              <label htmlFor="buyer-profile-email" className="block text-[10px] font-bold uppercase tracking-widest text-primary/70 mb-2">
                {t("email")}
              </label>
              <input
                id="buyer-profile-email"
                type="email"
                defaultValue={session?.user?.email ?? ""}
                disabled
                className="w-full border border-primary/10 rounded-xl px-4 py-3 text-sm bg-surface-container text-on-surface-variant cursor-not-allowed"
              />
            </div>
            <div className="sm:col-span-2">
              <span className="block text-[10px] font-bold uppercase tracking-widest text-primary/70 mb-2">
                {t("photo")}
              </span>
              <label className="relative focus-within:ring-2 focus-within:ring-secondary flex items-center gap-2 border border-primary/15 rounded-xl px-4 py-3 text-sm bg-background cursor-pointer hover:bg-primary/5 transition-colors">
                <MdUpload className="text-secondary shrink-0" />
                <span className="text-primary/70 text-xs truncate">
                  {selectedFile ? selectedFile.name : t("upload")}
                </span>
                <input
                  type="file"
                  accept="image/*"
                  className="sr-only"
                  onChange={handleFileChange}
                />
              </label>
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="buyer-profile-about" className="block text-[10px] font-bold uppercase tracking-widest text-primary/70 mb-2">
                {t("about")}
              </label>
              <textarea
                id="buyer-profile-about"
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
                t("saveChanges")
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

      
      <div className="grid sm:grid-cols-2 gap-4">
        <Link
          href="/buyer/coins"
          className="flex items-center gap-4 bg-white rounded-2xl border border-primary/5 shadow-sm p-5 hover:border-secondary/20 hover:shadow-md transition-all group"
        >
          <div className="w-10 h-10 rounded-xl bg-secondary/10 flex items-center justify-center group-hover:bg-secondary/20 transition-colors shrink-0">
            <MdToll className="text-sm text-amber-500" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="font-bold text-primary text-sm">{t("buyCoins")}</p>
            <p className="text-xs text-primary/70 mt-0.5">
              {t("topUp")}
            </p>
          </div>
          <MdArrowForward className="text-base" />
        </Link>
        <Link
          href="/buyer/tasks/new"
          className="flex items-center gap-4 bg-white rounded-2xl border border-primary/5 shadow-sm p-5 hover:border-secondary/20 hover:shadow-md transition-all group"
        >
          <div className="w-10 h-10 rounded-xl bg-secondary/10 flex items-center justify-center group-hover:bg-secondary/20 transition-colors shrink-0">                    <MdAddCircle className="text-lg text-secondary" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="font-bold text-primary text-sm">{t("postTask")}</p>
            <p className="text-xs text-primary/70 mt-0.5">{t("postTaskBody")}</p>
          </div>
          <MdArrowForward className="text-base" />
        </Link>
      </div>
      <div className="bg-white rounded-2xl border border-primary/5 shadow-sm p-5 space-y-3">
        <h2 className="font-bold text-primary text-sm">{t("notifications")}</h2>
        <PushSettings />
      </div>
    </div>
  );
}
