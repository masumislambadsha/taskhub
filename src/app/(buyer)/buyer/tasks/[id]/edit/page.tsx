"use client";

import "@/app/heroui-components.css";

import { MdArrowBack, MdCalendarToday, MdExpandMore } from "react-icons/md";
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
import Swal from "sweetalert2";
import type { Selection } from "@heroui/react";
import {
  Dropdown,
  DropdownMenu,
  DropdownPopover,
  DropdownSection,
  DropdownItem,
  Button,
  DatePicker,
  DateField,
  Calendar,
} from "@heroui/react";
import { parseDate } from "@internationalized/date";

const confirmTheme = {
  confirmButtonColor: "#4a9782",
  cancelButtonColor: "#004030",
};

export default function EditTaskPage() {
  const t = useTranslations("editTask");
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
      reset({
        title: task.title,
        details: task.details,
        category: task.category,
        requiredWorkers: task.requiredWorkers,
        payableAmount: task.payableAmount,
        completionDate: task.completionDate.split("T")[0],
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
                <DropdownPopover className="min-w-[240px] bg-transparent backdrop-blur-sm border border-primary/10 shadow-xl rounded-xl">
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
              <DatePicker
                aria-label={t("deadline")}
                className="w-full"
                value={watch("completionDate") ? parseDate(watch("completionDate")) : null}
                minValue={parseDate(new Date().toISOString().split("T")[0])}
                onChange={(date) => {
                  if (date) {
                    setValue("completionDate", date.toString(), {
                      shouldValidate: true,
                    });
                  }
                }}
              >
                <DateField.Group className="h-11 border border-primary/20 bg-background rounded-lg px-3 justify-between flex items-center gap-2 focus-within:ring-2 focus-within:ring-secondary transition-all">
                  <DateField.Input className="flex-1 text-sm text-primary">
                    {(segment) => (
                      <DateField.Segment
                        segment={segment}
                        className="focus:bg-secondary/20 focus:text-secondary rounded px-0.5 outline-none"
                      />
                    )}
                  </DateField.Input>
                  <DateField.Suffix>
                    <DatePicker.Trigger className="p-1.5 -mr-1 rounded-md hover:bg-primary/5 text-primary/70 transition-colors">
                      <MdCalendarToday className="text-lg" />
                    </DatePicker.Trigger>
                  </DateField.Suffix>
                </DateField.Group>
                <DatePicker.Popover className="bg-transparent backdrop-blur-sm border border-primary/10 shadow-2xl rounded-2xl p-6 min-w-[290px] md:min-w-[320px]">
                  <Calendar aria-label={t("deadline")} className="w-full">
                    <Calendar.Header className="flex items-center justify-between gap-2 mb-2">
                      <Calendar.YearPickerTrigger className="flex-1 flex justify-start text-base font-extrabold text-primary px-3 py-2 rounded-xl hover:bg-primary/5 transition-colors group">
                        <Calendar.YearPickerTriggerHeading />
                        <MdExpandMore className="ml-1 text-primary/30 group-hover:text-primary transition-colors" />
                      </Calendar.YearPickerTrigger>
                      <div className="flex gap-1.5 shrink-0">
                        <Calendar.NavButton
                          slot="previous"
                          className="w-9 h-9 flex items-center justify-center rounded-xl hover:bg-primary/5 text-primary/70 transition-colors border border-primary/5"
                        />
                        <Calendar.NavButton
                          slot="next"
                          className="w-9 h-9 flex items-center justify-center rounded-xl hover:bg-primary/5 text-primary/70 transition-colors border border-primary/5"
                        />
                      </div>
                    </Calendar.Header>
                    <Calendar.Grid className="w-full border-separate border-spacing-y-1">
                      <Calendar.GridHeader>
                        {(day) => (
                          <Calendar.HeaderCell className="text-[11px] font-black text-primary/70 uppercase tracking-widest pb-4">
                            {day}
                          </Calendar.HeaderCell>
                        )}
                      </Calendar.GridHeader>
                      <Calendar.GridBody>
                        {(date) => (
                          <Calendar.Cell
                            date={date}
                            className="w-9 h-9 text-sm rounded-xl font-bold transition-all data-[selected=true]:bg-primary data-[selected=true]:text-white data-[outside-month=true]:opacity-20 hover:bg-secondary/10 hover:text-secondary cursor-pointer flex items-center justify-center data-[disabled=true]:opacity-10 data-[disabled=true]:cursor-not-allowed data-[today=true]:border data-[today=true]:border-secondary/30"
                          />
                        )}
                      </Calendar.GridBody>
                    </Calendar.Grid>
                    <Calendar.YearPickerGrid className="w-full">
                      <Calendar.YearPickerGridBody>
                        {({ year }) => (
                          <Calendar.YearPickerCell
                            year={year}
                            className="p-2 text-sm font-semibold rounded-lg hover:bg-primary/5 text-primary data-[selected=true]:bg-primary data-[selected=true]:text-white transition-colors"
                          />
                        )}
                      </Calendar.YearPickerGridBody>
                    </Calendar.YearPickerGrid>
                  </Calendar>
                </DatePicker.Popover>
              </DatePicker>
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
    </div>
  );
}
