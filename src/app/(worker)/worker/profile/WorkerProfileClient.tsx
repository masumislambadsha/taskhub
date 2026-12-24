"use client";
import {
  MdAccountCircle,
  MdCheck,
  MdEdit,
  MdRefresh,
  MdUpload,
  MdVerified,
} from "react-icons/md";

import { useState, useRef, useEffect } from "react";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { isSharedDemoEmail } from "@/lib/demo-accounts";

interface Props {
  name: string;
  email: string;
  image: string | null;
  /** The name of the trust level, in the reader's language. */
  level: string;
}

export default function WorkerProfileClient({
  name,
  email,
  image,
  level,
}: Props) {
  const t = useTranslations("workerProfile");
  const te = useTranslations("errors");
  const { update } = useSession();
  const router = useRouter();

  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(image);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const nameRef = useRef<HTMLInputElement>(null);

  const [currentName, setCurrentName] = useState(name);

  
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setCurrentName(name);
  }, [name]);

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
      }
      const newName = nameRef.current?.value ?? name;
      const res = await fetch("/api/v1/user/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newName,
          ...(uploadedUrl && { image: uploadedUrl }),
        }),
      });
      if (!res.ok) throw new Error(t("saveFailed"));

      await update({ name: newName, image: uploadedUrl ?? image });
      router.refresh();

      setSaved(true);
      setEditing(false);
      setTimeout(() => setSaved(false), 2000);
    } catch (err) {
      setError(err instanceof Error ? err.message : t("wrong"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="lg:col-span-4 flex flex-col gap-4">
      <div className="bg-primary rounded-xl p-6 flex flex-col items-center text-center relative overflow-hidden">
        <div className="absolute -top-10 -right-10 w-40 h-40 rounded-full bg-secondary/10 pointer-events-none" />
        <div className="absolute -bottom-8 -left-8 w-32 h-32 rounded-full bg-white/5 pointer-events-none" />
        <div className="relative mb-4 z-10">
          {previewUrl ? (
            <img
              src={previewUrl}
              alt={t("photoAlt")}
              width={96}
              height={96}
              className="w-24 h-24 rounded-full object-cover ring-4 ring-white/20"
            />
          ) : (
            <div className="w-24 h-24 rounded-full bg-white/10 ring-4 ring-white/20 flex items-center justify-center">
              <MdAccountCircle
                className="text-white/70"
                style={{ fontSize: 48 }}
              />
            </div>
          )}
          <div className="absolute -bottom-1 -right-1 bg-secondary w-7 h-7 rounded-full flex items-center justify-center shadow-lg">
            <MdVerified className="text-white text-sm" />
          </div>
        </div>
        <h1 className="font-headline text-xl font-extrabold text-white tracking-tight z-10">
          {currentName}
        </h1>
        <p className="text-white/70 text-xs mt-1 z-10">{email}</p>
        <div className="flex gap-2 flex-wrap justify-center mt-3 z-10">
          <span className="bg-secondary/20 text-mint px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-widest">
            {level}
          </span>
        </div>
        {isSharedDemoEmail(email) && <p className="mt-5 z-10 text-xs text-white/70">{te("DEMO_ACCOUNT_SHARED")}</p>}
        {!editing && !isSharedDemoEmail(email) && (
          <button
            onClick={() => setEditing(true)}
            className="mt-5 z-10 flex items-center gap-1.5 text-xs font-semibold text-white/70 hover:text-white transition-colors"
          >
            <MdEdit className="text-sm" />
            {t("edit")}
          </button>
        )}
      </div>

      {editing && (
        <div className="bg-white rounded-xl border border-primary/5 shadow-sm p-5">
          {error && <p className="text-red-700 text-xs mb-3">{error}</p>}
          <h3 className="font-bold text-primary text-sm mb-4">{t("edit")}</h3>
          <div className="space-y-3">
            <div>
              <label htmlFor="worker-profile-name" className="block text-xs font-semibold text-primary/70 mb-1">
                {t("fullName")}
              </label>
              <input
                id="worker-profile-name"
                ref={nameRef}
                type="text"
                defaultValue={currentName}
                className="w-full border border-primary/15 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-secondary/30 bg-background text-primary"
              />
            </div>
            <div>
              <label htmlFor="worker-profile-email" className="block text-xs font-semibold text-primary/70 mb-1">
                {t("email")}
              </label>
              <input
                id="worker-profile-email"
                type="email"
                defaultValue={email}
                disabled
                className="w-full border border-primary/10 rounded-lg px-3 py-2.5 text-sm bg-background/60 text-primary/70 cursor-not-allowed"
              />
            </div>
            <div>
              <span className="block text-xs font-semibold text-primary/70 mb-1">
                {t("photo")}
              </span>
              <label className="relative focus-within:ring-2 focus-within:ring-secondary flex items-center gap-2 border border-primary/15 rounded-lg px-3 py-2.5 text-sm bg-background cursor-pointer hover:bg-primary/5 transition-colors">
                <MdUpload className="text-sm text-secondary" />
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
            <div className="flex gap-2 pt-1">
              <button
                onClick={handleSave}
                disabled={saving}
                className="flex-1 flex items-center justify-center gap-2 bg-primary text-white py-2.5 rounded-lg font-semibold text-sm hover:bg-primary/90 transition-colors disabled:opacity-60"
              >
                {saving ? (
                  <>
                    <MdRefresh className="text-sm animate-spin" />
                    {t("saving")}
                  </>
                ) : saved ? (
                  <>
                    <MdCheck className="text-sm" />
                    {t("saved")}
                  </>
                ) : (
                  t("saveChanges")
                )}
              </button>
              <button
                onClick={() => {
                  setEditing(false);
                  setSelectedFile(null);
                  setPreviewUrl(image);
                  setError(null);
                }}
                className="px-4 py-2.5 rounded-lg font-semibold text-sm text-primary/70 hover:bg-primary/5 transition-colors border border-primary/10"
              >
                {t("cancel")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
