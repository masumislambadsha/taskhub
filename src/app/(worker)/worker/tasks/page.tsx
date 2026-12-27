"use client";

import "@/app/heroui-components.css";
import { MdToll } from "react-icons/md";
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
  Input,
} from "@heroui/react";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import axios from "axios";
import { ITask } from "@/types";
import { useLocale, useTranslations } from "next-intl";
import { formatDate, formatNumber } from "@/lib/format";
import type { Locale } from "@/i18n/config";
import Link from "next/link";
import { useNavigatorFilters } from "@/lib/navigator/use-filters";
import CountUp from "@/components/ui/CountUp";
import { SkeletonTaskGrid } from "@/components/ui/Skeleton";
import SmartSearch from "@/components/worker/SmartSearch";
import { useTaskText } from "@/lib/use-task-text";

export default function WorkerTasksPage() {
  const t = useTranslations("workerTasks");
  const taskText = useTaskText();
  const locale = useLocale() as Locale;
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [minPayout, setMinPayout] = useState(0);
  const [sort, setSort] = useState("-createdAt");
  const [page, setPage] = useState(1);
  useNavigatorFilters({ search: setSearch, category: setCategory });

  const { data: categoriesData } = useQuery({
    queryKey: ["categories"],
    queryFn: () => axios.get("/api/v1/categories").then((r) => r.data),
    staleTime: 5 * 60 * 1000,
  });

  const { data, isLoading } = useQuery({
    queryKey: ["worker-tasks", search, category, minPayout, sort, page],
    queryFn: () =>
      axios
        .get("/api/v1/tasks", {
          params: { search, category, minPayout, sort, page, limit: 12 },
        })
        .then((r) => r.data),
  });

  const tasks: ITask[] = data?.tasks ?? [];
  const pages: number = data?.pages ?? 1;
  const categories: { name: string; icon: string }[] =
    categoriesData?.categories ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-headline text-2xl font-bold text-primary">
          {t("title")}
        </h1>
        <p className="text-primary/70 text-sm mt-1">
          {t("subtitle")}
        </p>
      </div>

      <SmartSearch />

      <div className="bg-white rounded-xl border border-primary/5 shadow-sm p-4 flex flex-col sm:flex-row  gap-3">
        <Input
          id="nav-field-search"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
          placeholder={t("search")}
          className="flex-1 min-w-48"
        />
        <Dropdown>
          <Button
            variant="outline"
            className="bg-background rounded-lg border-primary/10 text-primary/70 h-10 px-4 justify-between font-medium shadow-sm"
          >
            {category || t("allCategories")}
          </Button>
          <DropdownPopover className="min-w-[200px] bg-white">
            <DropdownMenu
              selectedKeys={new Set([category || ""])}
              selectionMode="single"
              onSelectionChange={(keys: Selection) => {
                const val = Array.from(keys)[0] as string;
                setCategory(val === "" ? "" : val);
                setPage(1);
              }}
            >
              <DropdownSection>
                <DropdownItem key="" id="" textValue={t("allCategories")}>
                  <DropdownItemIndicator />
                  <Label>{t("allCategories")}</Label>
                </DropdownItem>
                {categories.map((c: { name: string }) => (
                  <DropdownItem key={c.name} id={c.name} textValue={taskText.category(c.name)}>
                    <DropdownItemIndicator />
                    <Label className="">{taskText.category(c.name)}</Label>
                  </DropdownItem>
                ))}
              </DropdownSection>
            </DropdownMenu>
          </DropdownPopover>
        </Dropdown>
        <input
         
          value={minPayout || ""}
          onChange={(e) => {
            setMinPayout(Number(e.target.value));
            setPage(1);
          }}
          placeholder={t("minPayout")}
          className="w-full sm:w-28 h-[39px] px-4 py-2.5 rounded-lg shadow-sm border-primary/20 bg-background text-sm text-primary focus:outline-none "
        />
        <Dropdown>
          <Button
            variant="outline"
            className="bg-background rounded-lg border-primary/10 text-primary/70 h-10 px-4 justify-between font-medium shadow-sm"
          >
            {t(`sort.${sort}`)}
          </Button>
          <DropdownPopover className="min-w-[180px] bg-white">
            <DropdownMenu
              selectedKeys={new Set([sort])}
              selectionMode="single"
              onSelectionChange={(keys: Selection) => {
                const val = Array.from(keys)[0] as string;
                setSort(val);
                setPage(1);
              }}
            >
              <DropdownSection>
                {SORT_OPTIONS.map((o) => (
                  <DropdownItem key={o.value} id={o.value} textValue={t(`sort.${o.value}`)}>
                    <DropdownItemIndicator />
                    <Label>{t(`sort.${o.value}`)}</Label>
                  </DropdownItem>
                ))}
              </DropdownSection>
            </DropdownMenu>
          </DropdownPopover>
        </Dropdown>
      </div>

      {isLoading ? (
        <SkeletonTaskGrid count={6} />
      ) : tasks.length === 0 ? (
        <div className="text-center py-20 text-primary/70">{t("none")}</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {tasks.map((task) => (
            <div
              key={task._id}
              className="bg-white rounded-xl border border-primary/5 shadow-sm p-4 sm:p-6 flex flex-col gap-3 hover:border-secondary/30 transition-colors"
            >
              {task.imageUrl && (
                <img
                  src={task.imageUrl}
                  alt={task.title}
                  className="w-full h-32 object-cover rounded-lg"
                />
              )}
              <div className="flex items-start justify-between gap-2">
                <h3 className="font-bold text-primary text-lg leading-snug line-clamp-2">
                  {task.title}
                </h3>
                {task.category && (
                  <span className="text-xs bg-secondary/10 text-secondary px-2 py-0.5 rounded-full whitespace-nowrap">
                    {taskText.category(task.category)}
                  </span>
                )}
              </div>
              <p className="text-xs text-primary/70">{t("by", { name: task.buyerName })}</p>
              <div className="flex items-center justify-between text-sm">
                <span className="flex items-center gap-1 font-bold text-secondary">
                  <MdToll className="text-sm text-amber-500" />
                  <CountUp value={task.payableAmount} /> {t("coins")}
                </span>
                <span className="text-xs text-primary/70">
                  <CountUp value={task.requiredWorkers - task.filledWorkers} />{" "}
                  {t("slotsLeft")}
                </span>
              </div>
              <p className="text-xs text-primary/70">
                {t("deadline", { date: formatDate(task.completionDate, locale) })}
              </p>
              <Link
                href={`/worker/tasks/${task._id}`}
                className="mt-auto block text-center bg-primary text-white py-2.5 rounded-lg sm:text-sm font-semibold hover:bg-primary/90 transition-colors text-xs "
              >
                {t("viewDetails")}
              </Link>
            </div>
          ))}
        </div>
      )}

      {pages > 1 && (
        <div className="flex justify-center gap-2">
          {Array.from({ length: pages }, (_, i) => i + 1).map((p) => (
            <button
              key={p}
              onClick={() => setPage(p)}
              className={`w-9 h-9 rounded-lg text-sm font-semibold transition-colors ${page === p ? "bg-primary text-white" : "bg-white border border-primary/10 text-primary hover:border-secondary"}`}
            >
              {formatNumber(p, locale)}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

const SORT_OPTIONS = [{ value: "-createdAt" }, { value: "-payableAmount" }, { value: "completionDate" }];
