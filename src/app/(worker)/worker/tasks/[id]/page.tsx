"use client";
import { MdAdd, MdAddPhotoAlternate, MdChat, MdClose, MdToll } from 'react-icons/md';

import { useEffect, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  submissionSchema,
  SubmissionFormData,
} from "@/lib/validators/submission";
import axios from "axios";
import { useApiError } from "@/lib/use-api-error";
import { useIdempotencyKeys } from "@/lib/use-idempotency-keys";
import toast from "react-hot-toast";
import { ITask } from "@/types";
import { formatDistanceToNow } from "date-fns";
import { bn as dateFnsBn } from "date-fns/locale";
import { useLocale, useTranslations } from "next-intl";
import { formatDate } from "@/lib/format";
import type { Locale } from "@/i18n/config";
import CountUp from "@/components/ui/CountUp";
import { getConversationId } from "@/lib/conversation";
import { useSession } from "next-auth/react";
import { useTaskText } from "@/lib/use-task-text";

const IMGBB_KEY = process.env.NEXT_PUBLIC_IMGBB_API_KEY!;

export default function TaskDetailPage() {
  const t = useTranslations("workerTask");
  const taskText = useTaskText();
  const locale = useLocale() as Locale;
  const errorText = useApiError();
  const idem = useIdempotencyKeys();
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { data: session } = useSession();
  const [submitting, setSubmitting] = useState(false);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [imageUploading, setImageUploading] = useState(false);
  const [uploadedUrl, setUploadedUrl] = useState<string>("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  const { data: task, isLoading } = useQuery<ITask>({
    queryKey: ["task", id],
    queryFn: () => axios.get(`/api/v1/tasks/${id}`).then((r) => r.data),
  });

  // Opening the task starts its minimum-time clock (the server keeps the first time only).
  useEffect(() => {
    if (task && session?.user?.role === "worker") axios.post(`/api/v1/tasks/${id}/view`).catch(() => {});
  }, [id, task, session?.user?.role]);

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<SubmissionFormData>({
    resolver: zodResolver(submissionSchema),
    defaultValues: { proofLinks: [""] },
  });

  // The proof links are plain strings. react-hook-form's useFieldArray does not support arrays of
  // strings (it rendered no input at all), so the list is kept here and mirrored into the form.
  const [links, setLinks] = useState<string[]>([""]);
  function updateLinks(next: string[]) {
    setLinks(next);
    setValue("proofLinks", next, { shouldValidate: true });
  }

  async function handleImageChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setImagePreview(URL.createObjectURL(file));
    setImageUploading(true);
    const fd = new FormData();
    fd.append("image", file);
    try {
      const res = await toast.promise(
        axios.post(`https://api.imgbb.com/1/upload?key=${IMGBB_KEY}`, fd),
        {
          loading: t("uploading"),
          success: t("uploaded"),
          error: t("uploadFailed"),
        },
      );
      setUploadedUrl(res.data.data.url);
    } catch {
      setImagePreview(null);
    } finally {
      setImageUploading(false);
    }
  }

  async function onSubmit(data: SubmissionFormData) {
    setSubmitting(true);
    try {
      await axios.post(
        "/api/v1/submissions",
        {
          ...data,
          taskId: id,
          proofImageUrl: uploadedUrl || undefined,
        },
        idem.config(`submit:${id}`),
      );
      idem.done(`submit:${id}`);
      toast.success(t("sent"));
      router.push("/worker/submissions");
    } catch (err: unknown) {
      toast.error(axios.isAxiosError(err) ? errorText(err) : t("failed"));
    } finally {
      setSubmitting(false);
    }
  }

  if (isLoading)
    return (
      <div className="animate-pulse space-y-4">
        <div className="h-64 bg-white rounded-xl" />
        <div className="h-40 bg-white rounded-xl" />
      </div>
    );
  if (!task)
    return (
      <div className="text-center py-20 text-primary/70">{t("notFound")}</div>
    );

  // The shared Zod schema carries English sentences; these are the ones this form can show.
  const VALIDATION: Record<string, string> = {
    "Please provide submission details": "needDetails",
    "At least one proof link is required": "needLink",
    "Invalid URL": "badUrl",
  };
  const validation = (m?: string) => (m && VALIDATION[m] ? t(`validation.${VALIDATION[m]}`) : m);

  const remaining = task.requiredWorkers - task.filledWorkers;
  const deadline = new Date(task.completionDate);

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      {task.imageUrl && (
        <img
          src={task.imageUrl}
          alt={task.title}
          className="w-full h-56 object-cover rounded-xl"
        />
      )}

      <div className="bg-white rounded-xl border border-primary/5 shadow-sm p-4 sm:p-6 space-y-4">
        <div className="flex items-start justify-between gap-4">
          <h1 className="font-headline text-2xl font-bold text-primary">
            {task.title}
          </h1>
          {task.category && (
            <span className="text-xs bg-secondary/10 text-secondary px-3 py-1 rounded-full whitespace-nowrap">
              {taskText.category(task.category)}
            </span>
          )}
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="bg-background rounded-lg p-3 text-center">
            <div className="text-xs text-primary/70 mb-1">{t("payout")}</div>
            <div className="font-bold text-secondary flex items-center justify-center gap-1">
              <MdToll className="text-sm text-amber-500" />
              <CountUp value={task.payableAmount} />
            </div>
          </div>
          <div className="bg-background rounded-lg p-3 text-center">
            <div className="text-xs text-primary/70 mb-1">{t("slotsLeft")}</div>
            <div className="font-bold text-primary">
              <CountUp value={remaining} />
            </div>
          </div>
          <div className="bg-background rounded-lg p-3 text-center">
            <div className="text-xs text-primary/70 mb-1">{t("deadline")}</div>
            <div className="font-bold text-primary text-xs">
              {formatDate(deadline, locale)}
            </div>
          </div>
          <div className="bg-background rounded-lg p-3 text-center">
            <div className="text-xs text-primary/70 mb-1">{t("timeLeft")}</div>
            <div className="font-bold text-primary text-xs">
              {formatDistanceToNow(deadline, locale === "bn" ? { locale: dateFnsBn } : undefined)}
            </div>
          </div>
        </div>

        <div>
          <h3 className="font-bold text-primary mb-2">{t("description")}</h3>
          <p className="text-primary/70 text-sm leading-relaxed whitespace-pre-wrap">
            {task.details}
          </p>
        </div>

        <div>
          <h3 className="font-bold text-primary mb-2">
            {t("instructions")}
          </h3>
          <div className="bg-secondary/5 border border-secondary/20 rounded-lg p-4">
            <p className="text-primary/70 text-sm leading-relaxed whitespace-pre-wrap">
              {task.submissionInfo}
            </p>
          </div>
        </div>

        <div className="flex items-center justify-between">
          <p className="text-xs text-primary/70">{t("postedBy", { name: task.buyerName })}</p>
          {session?.user && (
            <button
              onClick={() => {
                const convId = getConversationId(
                  id,
                  session.user.id,
                  task.buyerId,
                );
                router.push(
                  `/worker/messages?conv=${convId}&taskId=${id}&taskTitle=${encodeURIComponent(task.title)}&otherId=${task.buyerId}&otherName=${encodeURIComponent(task.buyerName)}`,
                );
              }}
              className="flex items-center gap-1.5 text-xs font-semibold text-secondary hover:text-primary border border-secondary/30 hover:border-primary/30 px-3 py-1.5 rounded-lg transition-colors"
            >
              <MdChat className="text-sm" />
              {t("messageBuyer")}
            </button>
          )}
        </div>
      </div>

      {task.status !== "open" || remaining <= 0 ? (
        <div className="bg-yellow-50 border border-yellow-200 rounded-xl p-6 text-center">
          <p className="text-yellow-800 font-semibold">
            {t("closed")}
          </p>
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-primary/5 shadow-sm p-4 sm:p-6">
          <h2 className="font-bold text-primary text-lg mb-5">
            {t("submitTitle")}
          </h2>
          <form method="post" onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div>
              <label htmlFor="submission-details" className="block text-sm font-medium text-primary mb-1.5">
                {t("details")}
              </label>
              <textarea
                id="submission-details"
                {...register("details")}
                rows={4}
                className="w-full px-4 py-3 rounded-lg border border-primary/20 bg-background focus:outline-none focus:ring-2 focus:ring-secondary text-primary text-sm resize-none"
                placeholder={t("detailsPlaceholder")}
              />
              {errors.details && (
                <p className="text-red-700 text-xs mt-1">
                  {validation(errors.details.message)}
                </p>
              )}
            </div>

            <div>
              <label className="block text-sm font-medium text-primary mb-1.5">
                {t("proofLinks")} <span className="text-primary/70"></span>
              </label>
              {links.map((link, i) => (
                <div key={i} className="flex gap-2 mb-2">
                  <input
                    value={link}
                    onChange={(e) => updateLinks(links.map((l, n) => (n === i ? e.target.value : l)))}
                    type="url"
                    className="flex-1 px-4 py-2.5 rounded-lg border border-primary/20 bg-background focus:outline-none focus:ring-2 focus:ring-secondary text-primary text-sm"
                    placeholder="https://..."
                  />
                  {links.length > 1 && (
                    <button
                      type="button"
                      onClick={() => updateLinks(links.filter((_, n) => n !== i))}
                      className="p-2.5 text-red-400 hover:text-red-600"
                    >
                      <MdClose className="text-sm" />
                    </button>
                  )}
                </div>
              ))}
              <button
                type="button"
                onClick={() => updateLinks([...links, ""])}
                className="text-xs text-secondary hover:text-primary flex items-center gap-1 mt-2"
              >
                <MdAdd className="text-sm" /> {t("addLink")}
              </button>

              {errors.proofLinks && (
                <p className="text-red-700 text-xs mt-1">
                  {validation(errors.proofLinks.message) || t("badLinks")}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="submission-proof-image" className="block text-sm font-medium text-primary mb-1.5">
                {t("proofImage")} <span className="text-primary/70">{t("optional")}</span>
              </label>
              <input
                id="submission-proof-image"
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleImageChange}
              />
              {imagePreview ? (
                <div className="relative rounded-lg overflow-hidden border border-primary/20 bg-background">
                  <img
                    src={imagePreview}
                    alt={t("previewAlt")}
                    className="w-full h-40 object-cover"
                  />
                  <div className="absolute inset-0 bg-black/40 opacity-0 hover:opacity-100 transition-opacity flex items-center justify-center gap-3">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="bg-white text-primary text-xs font-semibold px-3 py-1.5 rounded-lg"
                    >
                      {t("change")}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setImagePreview(null);
                        setUploadedUrl("");
                      }}
                      className="bg-red-500 text-white text-xs font-semibold px-3 py-1.5 rounded-lg"
                    >
                      {t("remove")}
                    </button>
                  </div>
                  {imageUploading && (
                    <div className="absolute inset-0 bg-white/70 flex items-center justify-center">
                      <span className="text-sm text-primary/70 font-medium animate-pulse">
                        {t("uploadingShort")}
                      </span>
                    </div>
                  )}
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full h-32 rounded-lg border-2 border-dashed border-primary/20 bg-background hover:border-secondary/40 hover:bg-secondary/5 transition-colors flex flex-col items-center justify-center gap-2 text-primary/70 hover:text-secondary"
                >
                  <MdAddPhotoAlternate className="text-3xl" />
                  <span className="text-sm font-medium">
                    {t("clickUpload")}
                  </span>
                </button>
              )}
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full bg-primary text-white py-3 rounded-lg font-bold hover:bg-primary/90 transition-colors disabled:opacity-60"
            >
              {submitting ? t("submitting") : t("submit")}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
