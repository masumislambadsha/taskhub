"use client";
import { MdAdd, MdChat, MdClose, MdToll } from 'react-icons/md';

import { useEffect, useState } from "react";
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
import { timeLeft } from "@/lib/time-ago";
import { useLocale, useTranslations } from "next-intl";
import { formatDate, formatNumber } from "@/lib/format";
import type { Locale } from "@/i18n/config";
import CountUp from "@/components/ui/CountUp";
import { getConversationId } from "@/lib/conversation";
import { useSession } from "next-auth/react";
import { useTaskText } from "@/lib/use-task-text";
import PictureField, { NO_PICTURE, type Picture } from "@/components/ui/PictureField";
import { useTaskTranslation } from "@/components/worker/useTaskTranslation";

export default function TaskDetailPage() {
  const t = useTranslations("workerTask");
  const tc = useTranslations("common");
  const taskText = useTaskText();
  const locale = useLocale() as Locale;
  const errorText = useApiError();
  const idem = useIdempotencyKeys();
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { data: session } = useSession();
  const [submitting, setSubmitting] = useState(false);
  const [proof, setProof] = useState(NO_PICTURE);
  const tr = useTaskTranslation(id);

  const { data: task, isLoading } = useQuery<ITask & { canTranslate?: boolean }>({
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
    trigger,
    formState: { errors, isSubmitted },
  } = useForm<SubmissionFormData>({
    resolver: zodResolver(submissionSchema),
    defaultValues: { proofLinks: [], proofImageUrl: "" },
  });

  // The proof links are plain strings. react-hook-form's useFieldArray does not support arrays of
  // strings (it rendered no input at all), so the list is kept here and mirrored into the form.
  const [links, setLinks] = useState<string[]>([""]);
  function updateLinks(next: string[]) {
    setLinks(next);
    // A line left empty is not a link.
    setValue("proofLinks", next.map((l) => l.trim()).filter(Boolean));
    if (isSubmitted) trigger("proofLinks");
  }
  function updateProof(next: Picture) {
    setProof(next);
    setValue("proofImageUrl", next.url);
    // "Add a picture or a link" stands at the links, so they are the ones to look at again.
    if (isSubmitted) trigger("proofLinks");
  }

  async function onSubmit(data: SubmissionFormData) {
    setSubmitting(true);
    try {
      await axios.post(
        "/api/v1/submissions",
        {
          ...data,
          taskId: id,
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
    "Add a picture or a link as proof": "needProof",
    "Invalid URL": "badUrl",
  };
  const validation = (m?: string) => (m && VALIDATION[m] ? t(`validation.${VALIDATION[m]}`) : m);

  const remaining = task.requiredWorkers - task.filledWorkers;
  const deadline = new Date(task.completionDate);
  // The buyer's words, or their translation while the reader has it on.
  const text = tr.shown ?? task;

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
            {text.title}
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
              {timeLeft(deadline, locale) ?? t("ended")}
            </div>
          </div>
        </div>

        {task.canTranslate && tr.offered(task) && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-primary/70">
            <button type="button" onClick={tr.toggle} disabled={tr.busy} className="font-semibold text-secondary hover:text-primary underline disabled:opacity-60">
              {tr.busy ? tr.t("busy") : tr.shown ? tr.t("original") : tr.t("button")}
            </button>
            {tr.shown && <span>{tr.t("note")}</span>}
          </div>
        )}

        <div>
          <h3 className="font-bold text-primary mb-2">{t("description")}</h3>
          <p className="text-primary/70 text-sm leading-relaxed whitespace-pre-wrap">
            {text.details}
          </p>
        </div>

        <div>
          <h3 className="font-bold text-primary mb-2">
            {t("instructions")}
          </h3>
          <div className="bg-secondary/5 border border-secondary/20 rounded-lg p-4">
            <p className="text-primary/70 text-sm leading-relaxed whitespace-pre-wrap">
              {text.submissionInfo}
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

            <p className="text-sm text-primary/70">{t("proofHelp")}</p>

            <PictureField id="submission-proof-image" label={t("proofImage")} alt={t("previewAlt")} value={proof} onChange={updateProof} />

            <div role="group" aria-labelledby="submission-links-label">
              <p id="submission-links-label" className="text-sm font-medium text-primary mb-1.5">
                {t("proofLinks")}
              </p>
              {links.map((link, i) => (
                <div key={i} className="flex gap-2 mb-2">
                  <input
                    value={link}
                    onChange={(e) => updateLinks(links.map((l, n) => (n === i ? e.target.value : l)))}
                    type="url"
                    aria-label={`${t("proofLinks")} ${formatNumber(i + 1, locale)}`}
                    className="min-w-0 flex-1 px-4 py-2.5 rounded-lg border border-primary/20 bg-background focus:outline-none focus:ring-2 focus:ring-secondary text-primary text-sm"
                    placeholder="https://..."
                  />
                  {links.length > 1 && (
                    <button
                      type="button"
                      onClick={() => updateLinks(links.filter((_, n) => n !== i))}
                      aria-label={t("removeLink")}
                      className="p-2.5 text-red-600 hover:text-red-700"
                    >
                      <MdClose aria-hidden className="text-sm" />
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

            <button
              type="submit"
              disabled={submitting || proof.busy}
              className="w-full bg-primary text-white py-3 rounded-lg font-bold hover:bg-primary/90 transition-colors disabled:opacity-60"
            >
              {submitting ? t("submitting") : proof.busy ? tc("picture.wait") : t("submit")}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
