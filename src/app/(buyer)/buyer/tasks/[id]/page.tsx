import { auth } from "@/lib/auth";
import { MdArrowBack, MdEdit } from 'react-icons/md';
import { connectDB } from "@/lib/db";
import Task from "@/models/Task";
import Submission from "@/models/Submission";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { formatDate, formatDateTime, formatNumber } from "@/lib/format";
import type { Locale } from "@/i18n/config";
import Link from "next/link";
import Badge from "@/components/ui/Badge";
import Image from "next/image";
import NamedIcon from "@/components/ui/NamedIcon";
import { categoryName } from "@/lib/task-categories";
import { isFinished } from "@/lib/task-state";

interface Props {
  params: Promise<{ id: string }>;
}

export default async function BuyerTaskDetailPage({ params }: Props) {
  const { id } = await params;
  const session = await auth();
  const t = await getTranslations("buyerTask");
  const te = await getTranslations("editTask");
  const tf = await getTranslations("taskForm");
  const locale = (await getLocale()) as Locale;
  const n = (v: number) => formatNumber(v, locale);
  await connectDB();

  const task = await Task.findOne({
    _id: id,
    buyerId: session!.user.id,
  }).lean();
  if (!task) notFound();

  const [totalSubs, pendingSubs, approvedSubs] =
    await Promise.all([
      Submission.countDocuments({ taskId: id }),
      Submission.countDocuments({ taskId: id, status: "pending" }),
      Submission.countDocuments({ taskId: id, status: "approved" }),
    ]);

  const submissions = await Submission.find({ taskId: id })
    .sort("-createdAt")
    .limit(20)
    .lean();

  return (
    <div className="space-y-8">
      
      <div className="flex items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-3 mb-2">
            <Link
              href="/buyer/tasks"
              aria-label={te("back")}
              className="text-primary/70 hover:text-primary transition-colors"
            >
              <MdArrowBack className="text-xl" />
            </Link>
            <Badge status={task.status} />
          </div>
          <h1 className="font-headline text-2xl font-bold text-primary">
            {task.title}
          </h1>
          <p className="text-primary/70 text-sm mt-1">
            {t("posted", { date: formatDate(task.createdAt as unknown as string, locale) })} ·{" "}
            {t("deadlineOn", { date: formatDate(task.completionDate, locale) })}
          </p>
        </div>
        {!isFinished(task) && (
          <Link
            href={`/buyer/tasks/${id}/edit`}
            className="shrink-0 flex items-center gap-2 bg-white border border-primary/10 text-primary px-4 py-2 rounded-lg text-sm font-semibold hover:border-secondary/30 transition-colors shadow-sm"
          >
            <MdEdit className="text-sm" />
            {t("edit")}
          </Link>
        )}
      </div>

      
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: t("total"), value: totalSubs, icon: "assignment" },
          { label: t("pending"), value: pendingSubs, icon: "pending" },
          { label: t("approved"), value: approvedSubs, icon: "check_circle" },
          {
            label: t("slots"),
            value: task.requiredWorkers - task.filledWorkers,
            icon: "group",
            accent: true,
          },
        ].map((s) => (
          <div
            key={s.label}
            className={`rounded-xl p-5 shadow-sm border ${s.accent ? "bg-primary text-white border-primary" : "bg-white border-primary/5"}`}
          >
            <NamedIcon name={s.icon} className={`text-xl ${s.accent ? "text-mint" : "text-secondary"}`} />
            <div
              className={`text-2xl font-bold font-headline ${s.accent ? "text-white" : "text-primary"}`}
            >
              {n(s.value)}
            </div>
            <div
              className={`text-xs mt-1 ${s.accent ? "text-white/70" : "text-primary/70"}`}
            >
              {s.label}
            </div>
          </div>
        ))}
      </div>

      <div className="grid lg:grid-cols-3 gap-6">
        
        <div className="lg:col-span-1 space-y-4">
          {task.imageUrl && (
            <div className="bg-white rounded-xl border border-primary/5 shadow-sm overflow-hidden">
              <Image
                src={task.imageUrl}
                alt={task.title}
                width={400}
                height={200}
                className="w-full h-48 object-cover"
              />
            </div>
          )}
          <div className="bg-white rounded-xl border border-primary/5 shadow-sm p-6 space-y-4">
            <h2 className="font-bold text-primary">{t("details")}</h2>
            {[
              { label: t("category"), value: task.category ? categoryName(tf, task.category) : t("general") },
              {
                label: t("payoutPer"),
                value: t("coinsValue", { n: n(task.payableAmount) }),
              },
              { label: t("required"), value: n(task.requiredWorkers) },
              { label: t("filled"), value: n(task.filledWorkers) },
              {
                label: t("deadline"),
                value: formatDate(task.completionDate, locale),
              },
            ].map((d) => (
              <div
                key={d.label}
                className="flex justify-between items-center text-sm"
              >
                <span className="text-primary/70">{d.label}</span>
                <span className="font-semibold text-primary">{d.value}</span>
              </div>
            ))}
          </div>

          <div className="bg-white rounded-xl border border-primary/5 shadow-sm p-6">
            <h2 className="font-bold text-primary mb-3">{t("description")}</h2>
            <p className="text-sm text-primary/70 leading-relaxed">
              {task.details}
            </p>
          </div>

          {task.submissionInfo && (
            <div className="bg-secondary/5 rounded-xl border border-secondary/10 p-6">
              <h2 className="font-bold text-primary mb-3">
                {t("instructions")}
              </h2>
              <p className="text-sm text-primary/70 leading-relaxed">
                {task.submissionInfo}
              </p>
            </div>
          )}
        </div>

        
        <div className="lg:col-span-2">
          <div className="bg-white rounded-xl border border-primary/5 shadow-sm overflow-hidden">
            <div className="px-6 py-4 border-b border-primary/5 flex items-center justify-between">
              <h2 className="font-bold text-primary">{t("submissions")}</h2>
              <Link
                href="/buyer/submissions"
                className="text-xs text-secondary hover:underline"
              >
                {t("reviewAll")}
              </Link>
            </div>
            {submissions.length === 0 ? (
              <div className="p-10 text-center text-primary/70 text-sm">
                {t("none")}
              </div>
            ) : (
              <div className="divide-y divide-primary/5">
                {submissions.map((s) => (
                  <div
                    key={String(s._id)}
                    className="px-6 py-4 flex items-center justify-between gap-4"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-primary text-sm">
                        {s.workerName}
                      </p>
                      <p className="text-xs text-primary/70 mt-0.5 truncate">
                        {s.details.slice(0, 80)}...
                      </p>
                      <p className="text-xs text-primary/70 mt-1">
                        {formatDateTime(s.createdAt as unknown as string, locale)}
                      </p>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <Badge status={s.status} />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
