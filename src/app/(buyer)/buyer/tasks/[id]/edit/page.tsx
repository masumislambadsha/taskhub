"use client";

import "@/app/heroui-components.css";

import { MdArrowBack, MdExpandMore } from "react-icons/md";
import { useParams, useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { taskSchema, TaskFormData } from "@/lib/validators/task";
import axios from "axios";
import toast from "react-hot-toast";
import { useEffect, useState } from "react";
import { TASK_CATEGORIES } from "@/lib/constants";
import Link from "next/link";
import { ITask } from "@/types";
import { useTranslations } from "next-intl";
import { useApiError } from "@/lib/use-api-error";
import { useTaskText } from "@/lib/use-task-text";
import { dhakaDateKey, lastDeadline } from "@/lib/dhaka-day";
import { isFinished } from "@/lib/task-state";
import Swal from "sweetalert2";
import type { Selection } from "@heroui/react";
import {
  Dropdown,
  DropdownMenu,
  DropdownPopover,
  DropdownSection,
  DropdownItem,
  Button,
} from "@heroui/react";
import DateInput from "@/components/ui/DateInput";

const confirmTheme = {
  confirmButtonColor: "#4a9782",
  cancelButtonColor: "#004030",
};

export default function EditTaskPage() {
  const t = useTranslations("editTask");
  const te = useTranslations("errors");
  const tx = useTaskText();
  const errorText = useApiError();
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  const { data: task } = useQuery<ITask>({
    queryKey: ["task-edit", id],
    queryFn: () => axios.get(`/api/v1/tasks/${id}`).then((r) => r.data),
  });

  const {
    register,
    handleSubmit,
    reset,
    watch,
    setValue,
    formState: { errors },
  } = useForm<TaskFormData>({
    resolver: zodResolver(taskSchema),
  });

  const category = watch("category") || "";

  useEffect(() => {
    if (task) {
      const deadline = dhakaDateKey(new Date(task.completionDate));
      reset({
        title: task.title,
        details: task.details,
        category: task.category,
        requiredWorkers: task.requiredWorkers,
        payableAmount: task.payableAmount,
        // A year beyond 9999 was accepted once. Such a task gets a new deadline.
        completionDate: deadline.startsWith("+") ? "" : deadline,
        submissionInfo: task.submissionInfo,
        imageUrl: task.imageUrl ?? "",
        minSeconds: task.minSeconds ?? 0,
      });
    }
  }, [task, reset]);

  async function onSubmit(data: TaskFormData) {
    const result = await Swal.fire({
      title: t("saveTitle"),
      text: t("saveText"),
      icon: "question",
      showCancelButton: true,
      confirmButtonText: t("saveYes"),
      cancelButtonText: t("cancel"),
      ...confirmTheme,
    });
    if (!result.isConfirmed) return;
    setLoading(true);
    try {
      await axios.put(`/api/v1/tasks/${id}`, data);
      toast.success(t("updated"));
      router.push("/buyer/tasks");
    } catch (err) {
      toast.error(errorText(err));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <div className="flex items-center gap-3">
        <Link
          href="/buyer/tasks"
          className="p-2 pl-0 rounded-lg hover:bg-primary/5 text-primary"
          aria-label={t("back")}
        >
          {" "}
          <MdArrowBack className="text-sm" />
        </Link>
        <h1 className="font-headline text-2xl font-bold text-primary">
          {t("title")}
        </h1>
      </div>

      {task && isFinished(task) ? (
        <p className="bg-white rounded-xl border border-primary/5 shadow-sm p-4 sm:p-6 text-primary/70">{te("TASK_FINISHED")}</p>
      ) : (
        <div className="bg-white rounded-xl border border-primary/5 shadow-sm p-4 sm:p-6">
          <form method="post" onSubmit={handleSubmit(onSubmit)} className="space-y-5">
            <div>
              <label htmlFor="edit-task-title" className="block text-sm font-medium text-primary mb-1.5">
                {t("taskTitle")}
              </label>
              <input
                id="edit-task-title"
                {...register("title")}
                className="w-full px-4 py-3 rounded-lg border border-primary/20 bg-background focus:outline-none focus:ring-2 focus:ring-secondary text-primary"
              />
              {errors.title && (
                <p className="text-red-700 text-xs mt-1">
                  {tx.validation(errors.title.message)}
                </p>
              )}
            </div>
            <div>
              <label htmlFor="edit-task-details" className="block text-sm font-medium text-primary mb-1.5">
                {t("description")}
              </label>
              <textarea
                id="edit-task-details"
                {...register("details")}
                rows={4}
                className="w-full px-4 py-3 rounded-lg border border-primary/20 bg-background focus:outline-none focus:ring-2 focus:ring-secondary text-primary resize-none"
              />
              {errors.details && (
                <p className="text-red-700 text-xs mt-1">
                  {tx.validation(errors.details.message)}
                </p>
              )}
            </div>
            <div>
              <label htmlFor="edit-task-submission-info" className="block text-sm font-medium text-primary mb-1.5">
                {t("instructions")}
              </label>
              <textarea
                id="edit-task-submission-info"
                {...register("submissionInfo")}
                rows={3}
                className="w-full px-4 py-3 rounded-lg border border-primary/20 bg-background focus:outline-none focus:ring-2 focus:ring-secondary text-primary resize-none"
              />
              {errors.submissionInfo && (
                <p className="text-red-700 text-xs mt-1">
                  {tx.validation(errors.submissionInfo.message)}
                </p>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <span className="block text-sm font-medium text-primary mb-1.5">
                  {t("category")}
                </span>
                <Dropdown>
                  <Button
                    aria-label={`${t("category")}: ${category ? tx.category(category) : t("selectCategory")}`}
                    variant="secondary"
                    className="w-full h-11 px-4 py-3 rounded-lg border border-primary/20 bg-background text-sm text-primary justify-between font-normal"
                  >
                    {category ? tx.category(category) : t("selectCategory")}
                    <MdExpandMore className="text-lg opacity-40" />
                  </Button>
                  <DropdownPopover className="min-w-[240px] bg-white border border-primary/10 shadow-xl rounded-xl">
                    <DropdownMenu
                      selectedKeys={new Set([category])}
                      selectionMode="single"
                      onSelectionChange={(keys: Selection) => {
                        const val = Array.from(keys)[0] as string;
                        setValue("category", val, { shouldValidate: true });
                      }}
                      className="p-1"
                    >
                      <DropdownSection>
                        {TASK_CATEGORIES.map((c) => (
                          <DropdownItem
                            key={c}
                            id={c}
                            textValue={tx.category(c)}
                            className={`rounded-lg transition-colors ${category === c ? "bg-primary text-white" : "hover:bg-primary/5 text-primary/70"}`}
                          >
                            {tx.category(c)}
                          </DropdownItem>
                        ))}
                      </DropdownSection>
                    </DropdownMenu>
                  </DropdownPopover>
                </Dropdown>
              </div>
              <div>
                <span className="block text-sm font-medium text-primary mb-1.5">
                  {t("deadline")}
                </span>
                <DateInput
                  label={t("deadline")}
                  value={watch("completionDate")}
                  min={dhakaDateKey(new Date())}
                  max={lastDeadline()}
                  onChange={(date) => setValue("completionDate", date, { shouldValidate: true })}
                />
                {errors.completionDate && (
                  <p className="text-red-700 text-xs mt-1">
                    {tx.validation(errors.completionDate.message)}
                  </p>
                )}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label htmlFor="edit-task-required-workers" className="block text-sm font-medium text-primary mb-1.5">
                  {t("workers")}
                </label>
                <input
                  id="edit-task-required-workers"
                  {...register("requiredWorkers", { valueAsNumber: true })}
                  type="number"
                  min={1}
                  className="w-full px-4 py-3 rounded-lg border border-primary/20 bg-background focus:outline-none focus:ring-2 focus:ring-secondary text-primary"
                />
              </div>
              <div>
                <label htmlFor="edit-task-payable-amount" className="block text-sm font-medium text-primary mb-1.5">
                  {t("payout")}
                </label>
                <input
                  id="edit-task-payable-amount"
                  {...register("payableAmount", { valueAsNumber: true })}
                  type="number"
                  min={1}
                  className="w-full px-4 py-3 rounded-lg border border-primary/20 bg-background focus:outline-none focus:ring-2 focus:ring-secondary text-primary"
                />
              </div>
            </div>
            <div>
              <label htmlFor="edit-task-image-url" className="block text-sm font-medium text-primary mb-1.5">
                {t("imageUrl")}
              </label>
              <input
                id="edit-task-image-url"
                {...register("imageUrl")}
                type="url"
                className="w-full px-4 py-3 rounded-lg border border-primary/20 bg-background focus:outline-none focus:ring-2 focus:ring-secondary text-primary"
                placeholder="https://..."
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-primary mb-1.5" htmlFor="edit-min-seconds">
                {t("minSeconds")}
              </label>
              {/* An empty box means no minimum: send 0, so a buyer can remove a minimum they set earlier. */}
              <input
                id="edit-min-seconds"
                {...register("minSeconds", { setValueAs: (v) => (v === "" || v == null ? 0 : Number(v)) })}
                type="number"
                min={0}
                max={3600}
                placeholder="0"
                className="w-full px-4 py-3 rounded-lg border border-primary/20 bg-background focus:outline-none focus:ring-2 focus:ring-secondary text-primary"
              />
              <p className="text-xs text-primary/70 mt-1">{t("minSecondsHelp")}</p>
              {errors.minSeconds && (
                <p className="text-red-700 text-xs mt-1">{tx.validation(errors.minSeconds.message)}</p>
              )}
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full bg-primary text-white py-3 rounded-lg font-bold hover:bg-primary/90 transition-colors disabled:opacity-60 text-xs sm:text-sm"
            >
              {loading ? t("saving") : t("save")}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
