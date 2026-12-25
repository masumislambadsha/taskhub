"use client";

import "@/app/heroui-components.css";
import {
  MdChevronLeft,
  MdChevronRight,
  MdClose,
  MdGroup,
  MdToll,
} from "react-icons/md";

import { useDeferredValue, useState } from "react";
import Link from "next/link";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import axios from "axios";
import { IUser, UserRole } from "@/types";
import Badge from "@/components/ui/Badge";
import { useTranslations, useLocale } from "next-intl";
import { formatDate, formatNumber } from "@/lib/format";
import type { Locale } from "@/i18n/config";
import { useApiError } from "@/lib/use-api-error";
import toast from "react-hot-toast";
import Swal from "sweetalert2";
import { useReadOnly } from "@/hooks/useReadOnly";
import { SkeletonTable } from "@/components/ui/Skeleton";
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

export default function AdminUsersPage() {
  const [page, setPage] = useState(1);
  const [role, setRole] = useState("");
  const [status, setStatus] = useState("");
  const [search, setSearch] = useState("");
  const q = useDeferredValue(search.trim());
  const qc = useQueryClient();
  const t = useTranslations("adminUsers");
  const ts = useTranslations("status");
  const tc = useTranslations("common");
  const locale = useLocale() as Locale;
  const errorText = useApiError();
  const { readOnly, userId } = useReadOnly();
  const readOnlyTitle = t("readOnly");
  const roleName = (r: string) => (ts.has(r) ? ts(r) : r);

  const { data, isLoading } = useQuery({
    queryKey: ["admin-users", page, role, status, q],
    queryFn: () =>
      axios
        .get("/api/v1/admin/users", { params: { page, role, status, q: q || undefined } })
        .then((r) => r.data),
  });

  const users: IUser[] = data?.users ?? [];
  const pages: number = data?.pages ?? 1;

  const updateMutation = useMutation({
    mutationFn: ({
      id,
      update,
    }: {
      id: string;
      update: Record<string, string>;
    }) => axios.patch(`/api/v1/admin/users/${id}`, update),
    onSuccess: () => {
      toast.success(t("toast.updated"));
      qc.invalidateQueries({ queryKey: ["admin-users"] });
    },
    onError: (err) => toast.error(errorText(err)),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => axios.delete(`/api/v1/admin/users/${id}`),
    onSuccess: () => {
      toast.success(t("toast.deleted"));
      qc.invalidateQueries({ queryKey: ["admin-users"] });
    },
    onError: (err) => toast.error(errorText(err)),
  });

  async function handleRoleChange(
    u: IUser,
    newRole: string,
    el: HTMLSelectElement,
  ) {
    const result = await Swal.fire({
      title: t("swal.roleTitle"),
      text: t("swal.roleText", { name: u.name, role: roleName(newRole) }),
      icon: "question",
      showCancelButton: true,
      confirmButtonText: t("swal.roleConfirm"),
      cancelButtonText: tc("cancel"),
      ...swalTheme,
    });
    if (result.isConfirmed) {
      updateMutation.mutate({ id: u._id, update: { role: newRole } });
    } else {
      el.value = u.role;
    }
  }

  async function handleToggleStatus(u: IUser) {
    const isSuspending = u.status === "active";
    const result = await Swal.fire({
      title: isSuspending ? t("swal.suspendTitle") : t("swal.activateTitle"),
      text: isSuspending
        ? t("swal.suspendText", { name: u.name })
        : t("swal.activateText", { name: u.name }),
      icon: isSuspending ? "warning" : "question",
      showCancelButton: true,
      confirmButtonText: isSuspending ? t("swal.suspendConfirm") : t("swal.activateConfirm"),
      cancelButtonText: tc("cancel"),
      ...(isSuspending ? dangerTheme : swalTheme),
    });
    if (result.isConfirmed) {
      updateMutation.mutate({
        id: u._id,
        update: { status: isSuspending ? "suspended" : "active" },
      });
    }
  }

  const resetMfaMutation = useMutation({
    mutationFn: (id: string) => axios.post(`/api/v1/admin/users/${id}/mfa-reset`),
    onSuccess: () => {
      toast.success(t("toast.mfaReset"));
      qc.invalidateQueries({ queryKey: ["admin-users"] });
    },
    onError: (err) => toast.error(errorText(err)),
  });

  async function handleResetMfa(u: IUser) {
    const result = await Swal.fire({
      title: t("swal.mfaTitle"),
      text: t("swal.mfaText", { name: u.name }),
      icon: "warning",
      showCancelButton: true,
      confirmButtonText: t("swal.mfaConfirm"),
      cancelButtonText: tc("cancel"),
      ...dangerTheme,
    });
    if (result.isConfirmed) resetMfaMutation.mutate(u._id);
  }

  async function handleDelete(u: IUser) {
    const result = await Swal.fire({
      title: t("swal.deleteTitle"),
      text: t("swal.deleteText", { name: u.name }),
      icon: "warning",
      showCancelButton: true,
      confirmButtonText: t("swal.deleteConfirm"),
      cancelButtonText: tc("cancel"),
      ...dangerTheme,
    });
    if (result.isConfirmed) deleteMutation.mutate(u._id);
  }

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

      
      <div className="flex gap-3 flex-wrap">
        <input
          type="search"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
          maxLength={100}
          aria-label={t("search")}
          placeholder={t("search")}
          className="h-10 w-full sm:w-64 rounded-lg border border-primary/10 bg-white px-3 text-sm text-primary shadow-sm focus:outline-none focus:ring-2 focus:ring-secondary"
        />
        <Dropdown>
           <Button
          variant="outline"
          className="bg-white border-primary/10 text-primary/70 h-10 px-4 pr-8 justify-between font-medium shadow-sm"
        >
            {role ? roleName(role) : t("allRoles")}
          </Button>
          <DropdownPopover className="min-w-[150px] bg-white">
            <DropdownMenu
              selectedKeys={new Set([role || ""])}
              selectionMode="single"
              onSelectionChange={(keys: Selection) => {
                setRole(Array.from(keys)[0] as string);
                setPage(1);
              }}
            >
              <DropdownSection>
                {[
                  { value: "", label: t("allRoles") },
                  { value: "worker", label: roleName("worker") },
                  { value: "buyer", label: roleName("buyer") },
                  { value: "admin", label: roleName("admin") },
                  { value: "demo_admin", label: roleName("demo_admin") },
                ].map((o) => (
                  <DropdownItem key={o.value} id={o.value} textValue={o.label}>
                    <DropdownItemIndicator />
                    <Label>{o.label}</Label>
                  </DropdownItem>
                ))}
              </DropdownSection>
            </DropdownMenu>
          </DropdownPopover>
        </Dropdown>
        <Dropdown>
           <Button
          variant="outline"
          className="bg-white border-primary/10 text-primary/70 h-10 px-4 pr-6 justify-between font-medium shadow-sm"
        >
            {status ? roleName(status) : t("allStatus")}
          </Button>
          <DropdownPopover className="min-w-[150px] bg-white">
            <DropdownMenu
              selectedKeys={new Set([status || ""])}
              selectionMode="single"
              onSelectionChange={(keys: Selection) => {
                setStatus(Array.from(keys)[0] as string);
                setPage(1);
              }}
            >
              <DropdownSection>
                {[
                  { value: "", label: t("allStatus") },
                  { value: "active", label: ts("active") },
                  { value: "suspended", label: ts("suspended") },
                ].map((o) => (
                  <DropdownItem key={o.value} id={o.value} textValue={o.label}>
                    <DropdownItemIndicator />
                    <Label>{o.label}</Label>
                  </DropdownItem>
                ))}
              </DropdownSection>
            </DropdownMenu>
          </DropdownPopover>
        </Dropdown>
        {(role || status || search) && (
          <button
            onClick={() => {
              setRole("");
              setStatus("");
              setSearch("");
              setPage(1);
            }}
            className="px-4 py-2.5 rounded-lg border border-primary/10 bg-white text-sm text-primary/70 hover:text-primary transition-colors flex items-center gap-1.5"
          >
            <MdClose className="text-sm" />
            {t("clear")}
          </button>
        )}
      </div>

      
      <div className="bg-white rounded-xl border border-primary/5 shadow-sm overflow-hidden">
        {isLoading ? (
          <SkeletonTable
            rows={8}
            cols={6}
            headers={[
              t("cols.user"),
              t("cols.role"),
              t("cols.coins"),
              t("cols.status"),
              t("cols.joined"),
              t("cols.actions"),
            ]}
          />
        ) : users.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 gap-3">
            <MdGroup className="text-5xl text-primary/20 block mb-2 mx-auto" />
            <p className="text-primary/70 text-sm">{t("empty")}</p>
          </div>
        ) : (
          <div className="divide-y divide-primary/5">
            {users.map((u) => (
              <div
                key={u._id}
                data-testid="user-row"
                className="flex flex-col sm:flex-row sm:items-center gap-3 px-4 sm:px-6 py-4 hover:bg-background/60 transition-colors"
              >
                
                <div className="flex items-center gap-3 flex-1 min-w-0">
                  <div className="w-10 h-10 rounded-full bg-secondary/10 flex items-center justify-center shrink-0 text-secondary font-bold text-sm">
                    {u.name?.[0]?.toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <p className="font-semibold text-primary text-sm truncate">
                      {u.name}
                    </p>
                    <p className="text-xs text-primary/70 truncate">
                      {u.email}
                    </p>
                    <p className="text-[10px] text-primary/70 mt-0.5 sm:hidden">
                      {t("joinedOn", { date: formatDate(u.createdAt, locale) })}
                    </p>
                  </div>
                </div>

                
                <div className="flex items-center gap-3 flex-wrap sm:flex-nowrap">
                  
                  <RoleDropdown
                    user={u}
                    onRoleChange={handleRoleChange}
                    disabledReason={
                      readOnly
                        ? readOnlyTitle
                        : u._id === userId
                          ? t("ownRole")
                          : undefined
                    }
                  />

                  
                  <Link
                    href={`/admin/ledger?account=user%3A${u._id}`}
                    aria-label={t("movements", { coins: formatNumber(u.coins, locale), name: u.name })}
                    className="flex items-center gap-1 bg-amber-50 px-2.5 py-1.5 rounded-lg hover:ring-1 hover:ring-amber-300"
                  >
                    <MdToll className="text-sm text-amber-500" />
                    <span className="text-xs font-bold text-primary">
                      {formatNumber(u.coins, locale)}
                    </span>
                  </Link>

                  
                  <Badge status={u.status} />

                  
                  <div className="flex flex-wrap items-center gap-2 w-full sm:w-44 shrink-0">
                    <button
                      onClick={() => handleToggleStatus(u)}
                      disabled={readOnly || u._id === userId}
                      title={
                        readOnly
                          ? readOnlyTitle
                          : u._id === userId
                            ? t("ownStatus")
                            : undefined
                      }
                      className={`disabled:opacity-50 disabled:cursor-not-allowed flex-1 text-xs py-1.5 rounded-lg font-medium transition-colors ${
                        u.status === "active"
                          ? "bg-yellow-50 text-yellow-700 hover:bg-yellow-100 border border-yellow-200"
                          : "bg-green-50 text-green-700 hover:bg-green-100 border border-green-200"
                      }`}
                    >
                      {u.status === "active" ? t("suspend") : t("activate")}
                    </button>
                    {u.role === "admin" && u.mfaSetUp && u._id !== userId && (
                      <button
                        onClick={() => handleResetMfa(u)}
                        disabled={readOnly || resetMfaMutation.isPending}
                        title={readOnly ? readOnlyTitle : t("resetMfaHint")}
                        data-testid="reset-mfa"
                        className="disabled:opacity-50 disabled:cursor-not-allowed basis-full order-last text-xs py-1.5 rounded-lg font-medium bg-slate-50 text-slate-700 hover:bg-slate-100 border border-slate-200 transition-colors"
                      >
                        {t("resetMfa")}
                      </button>
                    )}
                    <button
                      onClick={() => handleDelete(u)}
                      disabled={readOnly || u._id === userId}
                      title={
                        readOnly
                          ? readOnlyTitle
                          : u._id === userId
                            ? t("ownDelete")
                            : undefined
                      }
                      className="disabled:opacity-50 disabled:cursor-not-allowed flex-1 text-xs py-1.5 rounded-lg font-medium bg-red-50 text-red-700 hover:bg-red-100 border border-red-200 transition-colors"
                    >
                      {t("delete")}
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      
      {pages > 1 && (
        <div className="flex justify-center gap-2 flex-wrap">
          <button
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page === 1}
            aria-label={t("prev")}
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
              {formatNumber(p, locale)}
            </button>
          ))}
          <button
            onClick={() => setPage((p) => Math.min(pages, p + 1))}
            disabled={page === pages}
            aria-label={t("next")}
            className="w-9 h-9 rounded-lg text-sm font-semibold border border-primary/10 bg-white text-primary hover:border-secondary disabled:opacity-30 transition-colors flex items-center justify-center"
          >
            <MdChevronRight className="text-xl" />
          </button>
        </div>
      )}
    </div>
  );
}

function RoleDropdown({
  user,
  onRoleChange,
  disabledReason,
}: {
  user: IUser;
  onRoleChange: (u: IUser, role: string, el: HTMLSelectElement) => void;
  disabledReason?: string;
}) {
  const ROLES: UserRole[] = ["worker", "buyer", "admin", "demo_admin"];
  const ts = useTranslations("status");
  const roleLabel = (r: string) => (ts.has(r) ? ts(r) : r);
  return (
    <span title={disabledReason}>
      <Dropdown>
        <Button
          variant="outline"
          isDisabled={!!disabledReason}
          className="text-xs border border-primary/15 rounded-lg px-2.5 py-1.5 bg-background text-primary"
        >
          {roleLabel(user.role)}
        </Button>
        <DropdownPopover className="min-w-[120px] bg-white">
          <DropdownMenu
            selectedKeys={new Set([user.role])}
            selectionMode="single"
            onSelectionChange={(keys: Selection) => {
              const newRole = Array.from(keys)[0] as UserRole;
              if (!newRole || newRole === user.role) return;
              const fakeEl = { value: user.role } as HTMLSelectElement;
              onRoleChange(user, newRole, fakeEl);
            }}
          >
            <DropdownSection>
              {ROLES.map((r) => (
                <DropdownItem key={r} id={r} textValue={roleLabel(r)}>
                  <DropdownItemIndicator />
                  <Label>{roleLabel(r)}</Label>
                </DropdownItem>
              ))}
            </DropdownSection>
          </DropdownMenu>
        </DropdownPopover>
      </Dropdown>
    </span>
  );
}
