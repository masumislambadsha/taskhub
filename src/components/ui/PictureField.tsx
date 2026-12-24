"use client";

import { useEffect, useRef, useState } from "react";
import { MdAddPhotoAlternate, MdCheckCircle } from "react-icons/md";
import { useTranslations } from "next-intl";
import { uploadImage } from "@/lib/upload-image";
import { IMAGE_ACCEPT } from "@/lib/upload-limits";
import { useApiError } from "@/lib/use-api-error";

/** What a form keeps of its picture: the public address once it is stored, and whether one is on its way right now. */
export interface Picture {
  url: string;
  busy: boolean;
}
export const NO_PICTURE: Picture = { url: "", busy: false };

interface Props {
  id: string;
  label: React.ReactNode;
  /** What the chosen picture is, for people who cannot see it. */
  alt: string;
  value: Picture;
  onChange: (picture: Picture) => void;
}

/**
 * One picture of a form. It is sent as soon as it is chosen; the form waits with its own button while `value.busy`.
 * When the upload fails the picture disappears again and the reason stands below, so nobody sends a form believing
 * that a picture goes with it.
 */
export default function PictureField({ id, label, alt, value, onChange }: Props) {
  const t = useTranslations("common.picture");
  const errorText = useApiError();
  const input = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** The upload whose answer counts: choosing another picture or removing it makes earlier answers worthless. */
  const latest = useRef(0);

  // The browser keeps the chosen file in memory for as long as its preview address exists.
  useEffect(() => {
    if (preview) return () => URL.revokeObjectURL(preview);
  }, [preview]);

  async function choose(file: File) {
    const mine = ++latest.current;
    setError(null);
    setPreview(URL.createObjectURL(file));
    onChange({ url: "", busy: true });
    try {
      const url = await uploadImage(file);
      if (mine === latest.current) onChange({ url, busy: false });
    } catch (err) {
      if (mine !== latest.current) return;
      setPreview(null);
      setError(errorText(err));
      onChange(NO_PICTURE);
    }
  }

  function remove() {
    latest.current++;
    setPreview(null);
    onChange(NO_PICTURE);
  }

  return (
    <div role="group" aria-labelledby={`${id}-label`}>
      <label id={`${id}-label`} htmlFor={id} className="block text-sm font-medium text-primary mb-1.5">
        {label}
      </label>
      <input
        id={id}
        ref={input}
        type="file"
        accept={IMAGE_ACCEPT}
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          // Emptied, or choosing the same file again would not count as a change.
          e.target.value = "";
          if (file) choose(file);
        }}
      />
      {preview ? (
        <div className="rounded-lg overflow-hidden border border-primary/20 bg-background">
          {/* eslint-disable-next-line @next/next/no-img-element -- a file of this device, nothing for the image optimiser */}
          <img src={preview} alt={alt} className="w-full h-40 object-contain" />
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-primary/10 px-3 py-2">
            <p role="status" className="flex items-center gap-1.5 text-sm text-primary/70">
              {value.busy ? (
                <span className="animate-pulse">{t("uploading")}</span>
              ) : (
                <>
                  <MdCheckCircle aria-hidden className="text-secondary" /> {t("uploaded")}
                </>
              )}
            </p>
            <div className="flex gap-2">
              <button type="button" onClick={() => input.current?.click()} className="px-3 py-1.5 rounded-lg border border-primary/20 text-xs font-semibold text-primary hover:bg-primary/5">
                {t("change")}
              </button>
              <button type="button" onClick={remove} className="px-3 py-1.5 rounded-lg border border-red-200 text-xs font-semibold text-red-700 hover:bg-red-50">
                {t("remove")}
              </button>
            </div>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => input.current?.click()}
          className="w-full min-h-32 px-4 py-3 rounded-lg border-2 border-dashed border-primary/20 bg-background hover:border-secondary/40 hover:bg-secondary/5 transition-colors flex flex-col items-center justify-center gap-1 text-primary/70 hover:text-secondary"
        >
          <MdAddPhotoAlternate aria-hidden className="text-3xl" />
          <span className="text-sm font-medium">{t("choose")}</span>
          <span className="text-xs text-primary/70 text-center">{t("help")}</span>
        </button>
      )}
      {error && (
        <p role="alert" className="text-red-700 text-xs mt-1">
          {error}
        </p>
      )}
    </div>
  );
}
