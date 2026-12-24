"use client";

import "@/app/heroui-components.css";

import {
  MdAddPhotoAlternate,
  MdArrowBack,
  MdCalendarToday,
  MdExpandMore,
} from "react-icons/md";

import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { taskSchema, TaskFormData } from "@/lib/validators/task";
import axios from "axios";
import { useApiError } from "@/lib/use-api-error";
import { useIdempotencyKeys } from "@/lib/use-idempotency-keys";
import toast from "react-hot-toast";
import { useEffect, useRef, useState } from "react";
import { TASK_CATEGORIES } from "@/lib/constants";
import Link from "next/link";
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
import { useLocale, useTranslations } from "next-intl";
import { formatNumber } from "@/lib/format";
import type { Locale } from "@/i18n/config";
import { useTaskText } from "@/lib/use-task-text";

const confirmTheme = {
  confirmButtonColor: "#4a9782",
  cancelButtonColor: "#004030",
};

interface TemplateItem {
  id: string;
  name: string;
  data: { title: string; details: string; submissionInfo: string; category?: string; payableAmount?: number; requiredWorkers?: number; minLevel?: number; devices?: Array<"mobile" | "desktop"> };
}

const IMGBB_KEY = process.env.NEXT_PUBLIC_IMGBB_API_KEY!;

export default function NewTaskPage() {
  const t = useTranslations("newTask");
  const tx = useTaskText();
  const locale = useLocale() as Locale;
  const n = (v: number) => formatNumber(v, locale);
  const errorText = useApiError();
  const idem = useIdempotencyKeys();
  const { data: session } = useSession();
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [imageUploading, setImageUploading] = useState(false);
  const [uploadedUrl, setUploadedUrl] = useState<string>("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    getValues,
    formState: { errors },
    
  } = useForm<TaskFormData>({
    
    resolver: zodResolver(taskSchema),
    // `devices: []` matters: the two device checkboxes share one name, and with no default react-hook-form returns
    // `false` (not a list) when neither is ticked, which the schema rejects with no message shown.
    defaultValues: { requiredWorkers: 1, payableAmount: 10, devices: [] },
  });

  const category = watch("category") || "";
  const payableAmount = watch("payableAmount") || 0;
  const requiredWorkers = watch("requiredWorkers") || 0;
  const totalCost = Number(requiredWorkers) * Number(payableAmount);

  const hasEnough = (session?.user?.coins ?? 0) >= totalCost;
  const handleImageChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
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

  async function onSubmit(data: TaskFormData) {
    if (!hasEnough) {
      toast.error(t("notEnough"));
      router.push("/buyer/coins");
      return;
    }
    const result = await Swal.fire({
      title: t("postTitle"),
      text: t("postText", { coins: n(totalCost) }),
      icon: "question",
      showCancelButton: true,
      confirmButtonText: t("postYes"),
      cancelButtonText: t("cancel"),
      ...confirmTheme,
    });
    if (!result.isConfirmed) return;
    setLoading(true);
    try {
      const res = await axios.post(
        "/api/v1/tasks",
        { ...data, imageUrl: uploadedUrl },
        idem.config(),
      );
      idem.done();
      toast.success(t("created"));
      router.push(`/buyer/tasks/${res.data._id}/success`);
    } catch (err: unknown) {
      toast.error(errorText(err));
    } finally {
      setLoading(false);
    }
  }

  const [idea, setIdea] = useState("");
  const [drafting, setDrafting] = useState(false);
  const [aiNote, setAiNote] = useState<string | null>(null);

  /** Fills the form with an AI draft. Nothing is posted; the buyer edits and submits as usual. */
  async function writeWithAi() {
    setDrafting(true);
    setAiNote(null);
    try {
      const { data } = await axios.post("/api/v1/tasks/draft", { idea });
      if (data.policyIssue) {
        setAiNote(t("aiPolicy", { issue: data.policyIssue }));
        return;
      }
      const d = data.draft;
      const opts = { shouldValidate: true, shouldDirty: true } as const;
      setValue("title", d.title, opts);
      if (d.category) setValue("category", d.category, opts);
      setValue("details", d.steps.map((st: string, n: number) => `${n + 1}. ${st}`).join("\n"), opts);
      setValue("submissionInfo", d.proofRequirements.map((r: string) => `- ${r}`).join("\n"), opts);
      setValue("payableAmount", d.suggestedRewardCoins, opts);
      setValue("requiredWorkers", d.suggestedWorkers, opts);
      setValue("minLevel", d.minLevel, opts);
      setValue("draftedWithAI", true);
      setAiNote(t("aiReady", { coins: n(d.suggestedRewardCoins), reason: d.rewardReason, minutes: n(d.estimatedMinutes) }));
    } catch (err) {
      toast.error(axios.isAxiosError(err) && err.response ? errorText(err) : t("aiFailed"));
    } finally {
      setDrafting(false);
    }
  }

  const [templates, setTemplates] = useState<{ platform: TemplateItem[]; own: TemplateItem[] }>({ platform: [], own: [] });
  useEffect(() => {
    axios.get("/api/v1/task-templates").then((r) => setTemplates(r.data)).catch(() => undefined);
  }, []);

  function applyTemplate(id: string) {
    const tpl = [...templates.platform, ...templates.own].find((x) => x.id === id);
    if (!tpl) return;
    const opts = { shouldValidate: true, shouldDirty: true } as const;
    setValue("title", tpl.data.title, opts);
    setValue("details", tpl.data.details, opts);
    setValue("submissionInfo", tpl.data.submissionInfo, opts);
    if (tpl.data.category) setValue("category", tpl.data.category, opts);
    if (tpl.data.payableAmount) setValue("payableAmount", tpl.data.payableAmount, opts);
    if (tpl.data.requiredWorkers) setValue("requiredWorkers", tpl.data.requiredWorkers, opts);
    if (tpl.data.minLevel !== undefined) setValue("minLevel", tpl.data.minLevel, opts);
    setValue("devices", tpl.data.devices ?? [], opts);
  }

  async function saveAsTemplate() {
    const v = getValues();
    const ask = await Swal.fire({ title: t("tplTitle"), input: "text", inputLabel: t("tplName"), cancelButtonText: t("cancel"), inputValue: v.title?.slice(0, 60) ?? "", showCancelButton: true, ...confirmTheme });
    if (!ask.isConfirmed || !ask.value) return;
    try {
      const { data } = await axios.post("/api/v1/task-templates", {
        name: ask.value,
        data: { title: v.title, details: v.details, submissionInfo: v.submissionInfo, category: v.category || undefined, payableAmount: Number(v.payableAmount) || undefined, requiredWorkers: Number(v.requiredWorkers) || undefined, minLevel: v.minLevel, devices: v.devices?.length ? v.devices : undefined },
      });
      setTemplates((prev) => ({ ...prev, own: [data, ...prev.own] }));
      toast.success(t("tplSaved"));
    } catch {
      toast.error(t("tplFill"));
    }
  }

  return (
<div
  className="max-w-2xl mx-auto space-y-6"
  onWheel={(e) => {
    e.stopPropagation();
    const main = document.querySelector("main");
    if (main) main.scrollTop += e.deltaY;
  }}
>
      <div className="flex items-center gap-3">
        <Link
          href="/buyer/tasks"
          className="p-2 pl-0 rounded-lg hover:bg-primary/5 text-primary"
          aria-label={t("back")}
        > <MdArrowBack className="text-sm" />
        </Link>
        <div>
          <h1 className="font-headline text-2xl font-bold text-primary">
            {t("title")}
          </h1>
          <p className="text-primary/70 text-sm">
            {t("balance")}{" "}
            <span className="font-semibold text-secondary">
              {t("coinsValue", { n: n(session?.user?.coins ?? 0) })}
            </span>
          </p>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-primary/5 shadow-sm p-4 sm:p-6">
        
        <section className="rounded-xl border border-secondary/30 bg-secondary/5 p-4 space-y-2 mb-5" aria-label={t("aiLabel")}>
          <label htmlFor="new-task-idea" className="block text-sm font-medium text-primary">{t("aiTitle")}</label>
          <textarea
            id="new-task-idea"
            value={idea}
            maxLength={500}
            onChange={(e) => setIdea(e.target.value)}
            rows={3}
            placeholder={t("aiPlaceholder")}
            className="w-full px-4 py-3 rounded-lg border border-primary/20 bg-background focus:outline-none focus:ring-2 focus:ring-secondary text-primary text-sm"
          />
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <span className="text-xs text-primary/70">{t("aiHelp", { used: n(idea.length) })}</span>
            <button type="button" onClick={writeWithAi} disabled={drafting || idea.trim().length < 10} className="px-4 py-2 rounded-lg bg-secondary text-white text-sm font-semibold disabled:opacity-40">
              {drafting ? t("aiWriting") : t("aiButton")}
            </button>
          </div>
          {aiNote && <p className="text-xs text-primary/70">{aiNote}</p>}
        </section>

        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-primary/10 bg-white p-3">
        <label className="text-sm font-medium text-primary" htmlFor="template-picker">{t("tplStart")}</label>
        <select
          id="template-picker"
          defaultValue=""
          onChange={(e) => { applyTemplate(e.target.value); e.target.value = ""; }}
          className="flex-1 min-w-40 px-3 py-2 rounded-lg border border-primary/20 bg-background text-sm text-primary"
        >
          <option value="">{t("tplChoose")}</option>
          {templates.platform.length > 0 && (
            <optgroup label={t("tplPlatform")}>
              {templates.platform.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
            </optgroup>
          )}
          {templates.own.length > 0 && (
            <optgroup label={t("tplOwn")}>
              {templates.own.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
            </optgroup>
          )}
        </select>
        <button type="button" onClick={saveAsTemplate} className="text-sm font-semibold text-secondary hover:underline">{t("tplSave")}</button>
        <Link href="/buyer/tasks/bulk" className="text-sm font-semibold text-secondary hover:underline">{t("bulk")}</Link>
      </div>

      <form method="post" onSubmit={handleSubmit(onSubmit)} className="space-y-5">
          <div>
            <label htmlFor="new-task-title" className="block text-sm font-medium text-primary mb-1.5">
              {t("taskTitle")}
            </label>
            <input
              id="new-task-title"
              {...register("title")}
              className="w-full px-4 py-3 rounded-lg border border-primary/20 bg-background focus:outline-none focus:ring-2 focus:ring-secondary text-primary"
              placeholder={t("titlePlaceholder")}
            />
            {errors.title && (
              <p className="text-red-700 text-xs mt-1">
                {tx.validation(errors.title.message)}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="new-task-details" className="block text-sm font-medium text-primary mb-1.5">
              {t("description")}
            </label>
<textarea
  id="new-task-details"
  {...register("details")}
  rows={4}
  className="w-full px-4 py-3 rounded-lg border border-primary/20 bg-background focus:outline-none focus:ring-2 focus:ring-secondary text-primary resize-none"
  placeholder={t("detailsPlaceholder")}
  onWheel={(e) => {
    e.currentTarget.blur();
  }}
/>
            {errors.details && (
              <p className="text-red-700 text-xs mt-1">
                {tx.validation(errors.details.message)}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="new-task-submission-info" className="block text-sm font-medium text-primary mb-1.5">
              {t("instructions")}
            </label>
<textarea
  id="new-task-submission-info"
  {...register("submissionInfo")}
  rows={3}
  className="w-full px-4 py-3 rounded-lg border border-primary/20 bg-background focus:outline-none focus:ring-2 focus:ring-secondary text-primary resize-none"
  placeholder={t("instructionsPlaceholder")}
  onWheel={(e) => {
    e.currentTarget.blur();
  }}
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
              {errors.category && (
                <p className="text-red-700 text-xs mt-1">
                  {errors.category.message}
                </p>
              )}
            </div>
            <div>
              <span className="block text-sm font-medium text-primary mb-1.5">
                {t("deadline")}
              </span>
              <DatePicker
                aria-label={t("deadline")}
                className="w-full"
                placeholderValue={parseDate(
                  new Date().toISOString().split("T")[0],
                )}
                minValue={parseDate(new Date().toISOString().split("T")[0])}
                onChange={(date) => {
                  if (date) {
                    setValue("completionDate", date.toString(), {
                      shouldValidate: true,
                    });
                  }
                }}
              >
                <DateField.Group className="h-11 border border-primary/20 bg-background rounded-lg  flex items-center gap-2 focus-within:ring-2 focus-within:ring-secondary transition-all">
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

          <div>
            <label htmlFor="new-task-min-level" className="block text-sm font-medium text-primary mb-1.5">
              {t("level")}
            </label>
            <select
              id="new-task-min-level"
              {...register("minLevel", { valueAsNumber: true })}
              defaultValue={0}
              className="w-full px-4 py-3 rounded-lg border border-primary/20 bg-background focus:outline-none focus:ring-2 focus:ring-secondary text-primary"
            >
              <option value={0}>{t("level0")}</option>
              <option value={1}>{t("level1")}</option>
              <option value={2}>{t("level2")}</option>
              <option value={3}>{t("level3")}</option>
            </select>
            <p className="text-xs text-primary/70 mt-1">{t("levelHelp")}</p>
          </div>

          <fieldset>
            <legend className="block text-sm font-medium text-primary mb-1.5">{t("devices")}</legend>
            <div className="flex gap-4 text-sm text-primary">
              <label className="flex items-center gap-2"><input type="checkbox" value="mobile" {...register("devices")} /> {t("mobile")}</label>
              <label className="flex items-center gap-2"><input type="checkbox" value="desktop" {...register("devices")} /> {t("desktop")}</label>
            </div>
            <p className="text-xs text-primary/70 mt-1">{t("devicesHelp")}</p>
          </fieldset>

          <div>
            <label htmlFor="new-task-min-seconds" className="block text-sm font-medium text-primary mb-1.5">
              {t("minSeconds")}
            </label>
            <input
              id="new-task-min-seconds"
              {...register("minSeconds", { setValueAs: (v) => (v === "" || v == null ? undefined : Number(v)) })}
              type="number"
              min={0}
              max={3600}
              placeholder="0"
              className="w-full px-4 py-3 rounded-lg border border-primary/20 bg-background focus:outline-none focus:ring-2 focus:ring-secondary text-primary"
            />
            <p className="text-xs text-primary/70 mt-1">{t("minSecondsHelp")}</p>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label htmlFor="new-task-required-workers" className="block text-sm font-medium text-primary mb-1.5">
                {t("workers")}
              </label>
              <input
                id="new-task-required-workers"
                {...register("requiredWorkers", { valueAsNumber: true })}
                type="number"
                min={1}
                className="w-full px-4 py-3 rounded-lg border border-primary/20 bg-background focus:outline-none focus:ring-2 focus:ring-secondary text-primary"
              />
              {errors.requiredWorkers && (
                <p className="text-red-700 text-xs mt-1">
                  {tx.validation(errors.requiredWorkers.message)}
                </p>
              )}
            </div>
            <div>
              <label htmlFor="new-task-payable-amount" className="block text-sm font-medium text-primary mb-1.5">
                {t("payout")}
              </label>
              <input
                id="new-task-payable-amount"
                {...register("payableAmount", { valueAsNumber: true })}
                type="number"
                min={1}
                className="w-full px-4 py-3 rounded-lg border border-primary/20 bg-background focus:outline-none focus:ring-2 focus:ring-secondary text-primary"
              />
              {errors.payableAmount && (
                <p className="text-red-700 text-xs mt-1">
                  {tx.validation(errors.payableAmount.message)}
                </p>
              )}
            </div>
          </div>

          <div>
            <label htmlFor="new-task-image" className="block text-sm font-medium text-primary mb-1.5">
              {t("image")} <span className="text-primary/70">{t("optional")}</span>
            </label>
            <input
              id="new-task-image"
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

          
          <div
            className={`rounded-lg p-4 border ${hasEnough ? "bg-secondary/5 border-secondary/20" : "bg-red-50 border-red-200"}`}
          >
            <div className="flex justify-between items-center">
              <span className="text-sm font-medium text-primary">
                {t("totalCost")}
              </span>
              <span
                className={`font-bold text-lg ${hasEnough ? "text-secondary" : "text-red-600"}`}
              >
                {t("coinsValue", { n: n(totalCost) })}
              </span>
            </div>
            {!hasEnough && totalCost > 0 && (
              <p className="text-red-600 text-xs mt-1">
                {t("insufficient")}{" "}
                <Link href="/buyer/coins" className="underline">
                  {t("purchase")}
                </Link>
              </p>
            )}
          </div>

          <button
            type="submit"
            disabled={loading || !hasEnough}
            className="w-full bg-primary text-white py-3 rounded-lg font-bold hover:bg-primary/90 transition-colors disabled:opacity-60"
          >
            {loading ? t("creating") : t("post", { coins: n(totalCost) })}
          </button>
        </form>
      </div>
    </div>
  );
}
