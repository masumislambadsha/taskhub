"use client";

import "@/app/heroui-components.css";

import {
  Dropdown,
  DropdownMenu,
  DropdownPopover,
  DropdownItem,
  DropdownItemIndicator,
  Button,
  Label,
} from "@heroui/react";
import { MdFilterList, MdExpandMore } from "react-icons/md";
import { useRouter, useSearchParams } from "next/navigation";
import type { Selection } from "@heroui/react";
import { useTranslations } from "next-intl";

const FILTER_KEYS = ["all", "users", "tasks", "submissions", "withdrawals"] as const;

export default function ActivityFilter() {
  const t = useTranslations("adminActivity.filter");
  const filters = FILTER_KEYS.map((key) => ({ key, label: t(key) }));
  const router = useRouter();
  const searchParams = useSearchParams();
  const currentFilter = searchParams.get("filter") || "all";

  const selectedLabel =
    filters.find((f) => f.key === currentFilter)?.label || t("all");

  const handleAction = (keys: Selection) => {
    const key = Array.from(keys)[0] as string;
    const params = new URLSearchParams(searchParams.toString());
    if (key === "all") {
      params.delete("filter");
    } else {
      params.set("filter", key);
    }
    router.push(`?${params.toString()}`);
  };

  return (
    <Dropdown>
      <div className="relative">
        <Button
          variant="outline"
          className="bg-white border-primary/10 text-primary/70 h-10 px-4 min-w-[160px] justify-between font-medium shadow-sm"
        >
          <div className="flex items-center gap-2">
            <MdFilterList className="text-lg opacity-60" />
            {selectedLabel}
          </div>
          <MdExpandMore className="text-lg opacity-40 ml-2" />
        </Button>
      </div>
      <DropdownPopover className="min-w-[180px] bg-transparent backdrop-blur-sm">
        <DropdownMenu
          aria-label={t("aria")}
          onSelectionChange={handleAction}
          selectedKeys={new Set([currentFilter])}
          selectionMode="single"
          className="text-primary"
        >
          {filters.map((f) => (
            <DropdownItem key={f.key} id={f.key} textValue={f.label}>
              <DropdownItemIndicator />
              <Label className="capitalize font-medium">{f.label}</Label>
            </DropdownItem>
          ))}
        </DropdownMenu>
      </DropdownPopover>
    </Dropdown>
  );
}
