"use client";

import "@/app/heroui-components.css";
import {
  MdExpandLess,
  MdExpandMore,
  MdChevronLeft,
  MdChevronRight,
  MdClose,
  MdGroup,
  MdTaskAlt,
  MdToll,
} from "react-icons/md";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import axios from "axios";
import { useApiError } from "@/lib/use-api-error";
import { useTaskText } from "@/lib/use-task-text";
import { formatDate, formatNumber } from "@/lib/format";
import type { Locale } from "@/i18n/config";
import { useReadOnly } from "@/hooks/useReadOnly";
import { ITask } from "@/types";
import { isFinished } from "@/lib/task-state";
import Badge from "@/components/ui/Badge";
import toast from "react-hot-toast";
import Swal from "sweetalert2";
import Image from "next/image";
import type { Selection } from "@heroui/react";
import {
  Dropdown,
  DropdownMenu,
  DropdownPopover,
  DropdownSection,
  DropdownItem,
  DropdownItemIndicator,
  Button,
  Label,
} from "@heroui/react";

/** The shortest reason the server takes. */
const MIN_REASON = 5;

const swalTheme = {
  confirmButtonColor: "#4a9782",
  cancelButtonColor: "#004030",
  background: "#fff9e5",
  color: "#00281d",
};
const dangerTheme = {
  confirmButtonColor: "#dc2626",
  cancelButtonColor: "#004030",
  background: "#fff9e5",
  color: "#00281d",
};

export default function AdminTasksPage() {
  const tr = useTranslations("adminTasks");
  const ts = useTranslations("status");
  const taskText = useTaskText();
  const errorText = useApiError();
  const locale = useLocale() as Locale;
  const n = (v: number) => formatNumber(v, locale);
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState("");
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const qc = useQueryClient();
  const { readOnly } = useReadOnly();

  const { data, isLoading } = useQuery({
    queryKey: ["admin-tasks", page, status],
    queryFn: () =>
      axios
        .get("/api/v1/admin/tasks", { params: { page, status } })
        .then((r) => r.data),
  });

  const tasks: ITask[] = data?.tasks ?? [];
  const pages: number = data?.pages ?? 1;

  const statusMutation = useMutation({
    mutationFn: (body: { id: string; status: "open" | "blocked" | "archived"; reason?: string }) => axios.patch("/api/v1/admin/tasks", body),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin-tasks"] }),
    onError: (err) => toast.error(errorText(err)),
  });

  const unblock = async (t: ITask) => {
    const { isConfirmed } = await Swal.fire({
      title: tr("unblockTitle"),
      text: tr("unblockText"),
      icon: "warning",
      showCancelButton: true,
      confirmButtonText: tr("yesUnblock"),
      cancelButtonText: tr("cancel"),
      ...swalTheme,
    });
    if (isConfirmed) statusMutation.mutate({ id: t._id, status: "open" });
  };

  /** Both take a task away from its buyer, who is told why. */
  const takeDown = async (t: ITask, status: "blocked" | "archived") => {
    const { isConfirmed, value } = await Swal.fire({
      title: status === "blocked" ? tr("blockTitle") : tr("archiveTitle"),
      text: status === "blocked" ? tr("blockText") : tr("archiveText"),
      icon: "warning",
      input: "textarea",
      inputLabel: tr("reason"),
      inputPlaceholder: tr("reasonExample"),
      inputAttributes: { rows: "3", maxlength: "500" },
      inputValidator: (v) => ((v ?? "").trim().length < MIN_REASON ? tr("reasonShort", { min: n(MIN_REASON) }) : undefined),
      showCancelButton: true,
      confirmButtonText: status === "blocked" ? tr("yesBlock") : tr("yesArchive"),
      cancelButtonText: tr("cancel"),
      ...dangerTheme,
    });
    if (isConfirmed) statusMutation.mutate({ id: t._id, status, reason: String(value).trim() });
  };

  return (
    <div className="space-y-6">
      
      <div>
        <h1 className="font-headline text-2xl font-bold text-primary">
          {tr("title")}
        </h1>
        <p className="text-primary/70 text-sm mt-1">
          {tr("subtitle")}
        </p>
      </div>

      
      <div className="flex gap-3 flex-wrap">
        <Dropdown>
           <Button
          variant="outline"
          className="bg-white border-primary/10 text-primary/70 h-10 px-4 pr-8 justify-between font-medium shadow-sm"
        >
            {status ? ts(status) : tr("allStatus")}
          </Button>
          <DropdownPopover className="min-w-[160px] bg-white">
            <DropdownMenu
              selectedKeys={new Set([status || ""])}
              selectionMode="single"
              onSelectionChange={(keys: Selection) => {
                const val = Array.from(keys)[0] as string;
                setStatus(val);
                setPage(1);
              }}
            >
              <DropdownSection>
                {[
                  { value: "", label: tr("allStatus") },
                  { value: "open", label: ts("open") },
                  { value: "closed", label: ts("closed") },
                  { value: "blocked", label: ts("blocked") },
                  { value: "archived", label: ts("archived") },
                ].map((o) => (
                  <DropdownItem key={o.value} id={o.value} textValue={o.label}>
                    <DropdownItemIndicator />
                    <Label className="bg-transparent">{o.label}</Label>
                  </DropdownItem>
                ))}
              </DropdownSection>
            </DropdownMenu>
          </DropdownPopover>
        </Dropdown>
        {status && (
          <button
            onClick={() => {
              setStatus("");
              setPage(1);
            }}
            className="px-4 py-2.5 rounded-lg border border-primary/10 bg-white text-sm text-primary/70 hover:text-primary transition-colors flex items-center gap-1.5"
          >
            <MdClose className="text-sm" />
            {tr("clear")}
          </button>
        )}
      </div>

      
      <div className="bg-white rounded-xl border border-primary/5 shadow-sm overflow-hidden">
        {isLoading ? (
          <div className="divide-y divide-primary/5">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="flex items-center gap-4 px-5 py-4">
                <div className="w-10 h-10 rounded-full bg-slate-100 animate-pulse shrink-0" />
                <div className="flex-1 space-y-2">
                  <div className="h-4 w-48 bg-slate-100 rounded animate-pulse" />
                  <div className="h-3 w-28 bg-slate-100 rounded animate-pulse" />
                </div>
                <div className="h-5 w-16 bg-slate-100 rounded-full animate-pulse" />
              </div>
            ))}
          </div>
        ) : tasks.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 gap-3">
            <MdTaskAlt className="text-5xl text-primary/20" />
            <p className="text-primary/70 text-sm">{tr("empty")}</p>
          </div>
        ) : (
          <div className="divide-y divide-primary/5">
            {tasks.map((t) => {
              const isExpanded = expandedId === t._id;
              return (
                <div key={t._id}>
                  
                  <div className="flex flex-col sm:flex-row sm:items-center gap-3 px-4 sm:px-5 py-4 hover:bg-background/60 transition-colors">
                    
                    <div className="flex items-center gap-3 flex-1 min-w-0">
                      <div className="w-10 h-10 rounded-full bg-secondary/10 flex items-center justify-center shrink-0">
                        <MdTaskAlt className="text-lg text-secondary" />
                      </div>
                      <div className="min-w-0">
                        <p className="font-semibold text-primary text-sm truncate">
                          {t.title}
                        </p>
                        <p className="text-xs text-primary/70 mt-0.5">
                          {tr("by", {
                            name: t.buyerName,
                            date: formatDate(t.completionDate, locale),
                          })}
                        </p>
                      </div>
                    </div>

                    
                    <div className="flex items-center gap-2 sm:gap-5 flex-wrap sm:flex-nowrap">
                      
                      <div className="flex items-center gap-1 bg-primary/5 px-2.5 py-1.5 rounded-lg">
                        <MdGroup className="text-sm" />
                        <span className="text-xs font-semibold text-primary">
                          {n(t.filledWorkers)}/{n(t.requiredWorkers)}
                        </span>
                      </div>

                      
                      <div className="flex items-center gap-1 bg-amber-50 px-2.5 py-1.5 rounded-lg">
                        <MdToll className="text-sm text-amber-500" />
                        <span className="text-xs font-bold text-primary">
                          {n(t.payableAmount)}
                        </span>
                      </div>

                      <Badge status={t.status} />

                      
                      <div className="flex items-center gap-2 w-full sm:w-auto">
                        <button
                          onClick={() =>
                            setExpandedId(isExpanded ? null : t._id)
                          }
                          className="flex-1 sm:flex-none text-xs px-3 py-1.5 rounded-lg font-medium bg-primary/5 text-primary hover:bg-primary/10 border border-primary/10 transition-colors flex items-center justify-center gap-1"
                        >
                          {isExpanded ? <MdExpandLess className="text-secondary text-xl" /> : <MdExpandMore className="text-secondary text-xl" />}
                          {isExpanded ? tr("hide") : tr("details")}
                        </button>
                        {!isFinished(t) && (
                          <>
                            <button
                              onClick={() => (t.status === "blocked" ? unblock(t) : takeDown(t, "blocked"))}
                              disabled={readOnly}
                              title={readOnly ? tr("readOnly") : undefined}
                              className={`disabled:opacity-50 disabled:cursor-not-allowed flex-1 sm:flex-none text-xs px-3 py-1.5 rounded-lg font-medium transition-colors border ${
                                t.status === "blocked"
                                  ? "bg-green-50 text-green-700 hover:bg-green-100 border-green-200"
                                  : "bg-red-50 text-red-700 hover:bg-red-100 border-red-200"
                              }`}
                            >
                              {t.status === "blocked" ? tr("unblock") : tr("block")}
                            </button>
                            <button
                              onClick={() => takeDown(t, "archived")}
                              disabled={readOnly}
                              title={readOnly ? tr("readOnly") : undefined}
                              className="disabled:opacity-50 disabled:cursor-not-allowed flex-1 sm:flex-none text-xs px-3 py-1.5 rounded-lg font-medium transition-colors border bg-yellow-50 text-yellow-700 hover:bg-yellow-100 border-yellow-200"
                            >
                              {tr("archive")}
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  
                  {isExpanded && (
                    <div className="px-4 sm:px-5 pb-5 bg-background/40 border-t border-primary/5">
                      <div className="pt-4 space-y-4">
                        {t.imageUrl && (
                          <div className="relative w-full h-40 rounded-xl overflow-hidden">
                            <Image
                              src={t.imageUrl}
                              alt={t.title}
                              fill
                              className="object-cover"
                            />
                          </div>
                        )}
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-sm">
                          <div className="bg-white rounded-lg p-3 border border-primary/5">
                            <p className="text-primary/70 text-[10px] uppercase font-semibold mb-1">
                              {tr("buyer")}
                            </p>
                            <p className="text-primary font-medium text-sm truncate">
                              {t.buyerName}
                            </p>
                            <p className="text-primary/70 text-xs truncate">
                              {t.buyerEmail}
                            </p>
                          </div>
                          <div className="bg-white rounded-lg p-3 border border-primary/5">
                            <p className="text-primary/70 text-[10px] uppercase font-semibold mb-1">
                              {tr("reward")}
                            </p>
                            <p className="text-primary font-medium">
                              {tr("rewardValue", { count: n(t.payableAmount) })}
                            </p>
                          </div>
                          <div className="bg-white rounded-lg p-3 border border-primary/5">
                            <p className="text-primary/70 text-[10px] uppercase font-semibold mb-1">
                              {tr("workers")}
                            </p>
                            <p className="text-primary font-medium">
                              {n(t.filledWorkers)} / {n(t.requiredWorkers)}
                            </p>
                          </div>
                          <div className="bg-white rounded-lg p-3 border border-primary/5">
                            <p className="text-primary/70 text-[10px] uppercase font-semibold mb-1">
                              {tr("deadline")}
                            </p>
                            <p className="text-primary font-medium">
                              {formatDate(t.completionDate, locale)}
                            </p>
                          </div>
                          {t.category && (
                            <div className="bg-white rounded-lg p-3 border border-primary/5">
                              <p className="text-primary/70 text-[10px] uppercase font-semibold mb-1">
                                {tr("category")}
                              </p>
                              <p className="text-primary font-medium">
                                {taskText.category(t.category)}
                              </p>
                            </div>
                          )}
                          <div className="bg-white rounded-lg p-3 border border-primary/5">
                            <p className="text-primary/70 text-[10px] uppercase font-semibold mb-1">
                              {tr("created")}
                            </p>
                            <p className="text-primary font-medium">
                              {formatDate(t.createdAt, locale)}
                            </p>
                          </div>
                        </div>
                        {t.details && (
                          <div className="bg-white rounded-lg p-4 border border-primary/5">
                            <p className="text-primary/70 text-[10px] uppercase font-semibold mb-2">
                              {tr("detailsLabel")}
                            </p>
                            <p className="text-primary/80 text-sm leading-relaxed">
                              {t.details}
                            </p>
                          </div>
                        )}
                        {t.submissionInfo && (
                          <div className="bg-white rounded-lg p-4 border border-primary/5">
                            <p className="text-primary/70 text-[10px] uppercase font-semibold mb-2">
                              {tr("submissionInfo")}
                            </p>
                            <p className="text-primary/80 text-sm leading-relaxed">
                              {t.submissionInfo}
                            </p>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      
      {pages > 1 && (
        <div className="flex justify-center gap-2 flex-wrap">
          <button
            aria-label={tr("previous")}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page === 1}
            className="w-9 h-9 rounded-lg text-sm font-semibold border border-primary/10 bg-white text-primary hover:border-secondary disabled:opacity-30 transition-colors flex items-center justify-center"
          >
            <MdChevronLeft className="text-xl" />
          </button>
          {Array.from({ length: pages }, (_, i) => i + 1).map((p) => (
            <button
              key={p}
              onClick={() => setPage(p)}
              className={`w-9 h-9 rounded-lg text-sm font-semibold transition-colors ${
                page === p
                  ? "bg-primary text-white"
                  : "bg-white border border-primary/10 text-primary hover:border-secondary"
              }`}
            >
              {n(p)}
            </button>
          ))}
          <button
            aria-label={tr("next")}
            onClick={() => setPage((p) => Math.min(pages, p + 1))}
            disabled={page === pages}
            className="w-9 h-9 rounded-lg text-sm font-semibold border border-primary/10 bg-white text-primary hover:border-secondary disabled:opacity-30 transition-colors flex items-center justify-center"
          >
            <MdChevronRight className="text-xl" />
          </button>
        </div>
      )}
    </div>
  );
}
