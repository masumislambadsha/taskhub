"use client";
import iconMap from '@/lib/iconMap';
import { MdAdd, MdCategory, MdClose, MdDelete, MdEdit, MdOpenInNew, MdTaskAlt, MdTrendingUp } from 'react-icons/md';

import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { useLocale, useTranslations } from "next-intl";
import { describeApiError } from "@/lib/error-codes";
import { formatNumber } from "@/lib/format";
import type { Locale } from "@/i18n/config";
import { useReadOnly } from "@/hooks/useReadOnly";
import { useTaskText } from "@/lib/use-task-text";

interface Category {
  _id: string;
  name: string;
  icon: string;
}

interface CategoryStats {
  _id: string;
  count: number;
  open: number;
}

const ICON_OPTIONS = [
  "category",
  "share",
  "videocam",
  "edit_note",
  "bug_report",
  "search",
  "table_rows",
  "shopping_bag",
  "code",
  "design_services",
  "translate",
  "photo_camera",
  "headphones",
  "school",
  "analytics",
];

export default function AdminCategoriesPage() {
  const t = useTranslations("adminCategories");
  const taskText = useTaskText();
  const tErr = useTranslations("errors");
  const locale = useLocale() as Locale;
  const n = (v: number) => formatNumber(v, locale);
  const [categories, setCategories] = useState<Category[]>([]);
  const [stats, setStats] = useState<Record<string, CategoryStats>>({});
  const [totalTasks, setTotalTasks] = useState(0);
  const [loading, setLoading] = useState(true);

  
  const [showModal, setShowModal] = useState(false);
  const [editTarget, setEditTarget] = useState<Category | null>(null);
  const [formName, setFormName] = useState("");
  const [formIcon, setFormIcon] = useState("category");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const { readOnly } = useReadOnly();
  const readOnlyTitle = t("readOnlyTitle");

  async function loadCategories() {
    setLoading(true);
    const res = await fetch("/api/v1/admin/categories");
    const data = await res.json();
    setCategories(data.categories ?? []);
    const map: Record<string, CategoryStats> = {};
    let total = 0;
    (data.taskStats ?? []).forEach((c: CategoryStats) => {
      map[c._id] = c;
      total += c.count;
    });
    setStats(map);
    setTotalTasks(total);
    setLoading(false);
  }

  useEffect(() => {
    // Initial fetch on mount; loadCategories sets state after the request.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadCategories();
  }, []);

  function openAdd() {
    setEditTarget(null);
    setFormName("");
    setFormIcon("category");
    setError("");
    setShowModal(true);
  }

  function openEdit(cat: Category) {
    setEditTarget(cat);
    setFormName(cat.name);
    setFormIcon(cat.icon);
    setError("");
    setShowModal(true);
  }

  async function handleSave() {
    if (!formName.trim()) {
      setError(t("nameRequired"));
      return;
    }
    setSaving(true);
    setError("");
    try {
      const url = editTarget
        ? `/api/v1/admin/categories/${editTarget._id}`
        : "/api/v1/admin/categories";
      const method = editTarget ? "PATCH" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: formName.trim(), icon: formIcon }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(describeApiError(tErr, data.error, res.status));
        return;
      }
      setShowModal(false);
      loadCategories();
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(cat: Category) {
    if (!confirm(t("confirmDelete", { name: taskText.category(cat.name) })))
      return;
    const res = await fetch(`/api/v1/admin/categories/${cat._id}`, {
      method: "DELETE",
    });
    if (!res.ok) {
      const body = await res.json().catch(() => null);
      toast.error(body?.error ? describeApiError(tErr, body.error, res.status) : t("deleteFailed"));
      return;
    }
    loadCategories();
  }

  const top = Object.values(stats).sort((x, y) => y.count - x.count)[0];

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-headline text-2xl font-bold text-primary">
            {t("title")}
          </h1>
          <p className="text-primary/70 text-sm mt-1">
            {t("subtitle")}
          </p>
        </div>
        <button
          onClick={openAdd}
          disabled={readOnly}
          title={readOnly ? readOnlyTitle : undefined}
          className="disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2 bg-primary text-white px-5 py-2.5 rounded-lg font-semibold text-sm hover:bg-primary/90 transition-colors shadow-sm self-start sm:self-auto sm:w-auto w-full"
        >
          <MdAdd className="text-sm" />
          {t("add")}
        </button>
      </div>

      
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl p-4 sm:p-6 border border-primary/5 shadow-sm">
          <MdCategory className="text-secondary text-2xl" />
          <div className="text-2xl sm:text-3xl font-bold font-headline text-primary">
            {n(categories.length)}
          </div>
          <div className="text-sm text-primary/70 mt-1">{t("statCategories")}</div>
        </div>
        <div className="bg-white rounded-xl p-4 sm:p-6 border border-primary/5 shadow-sm">
          <MdTaskAlt className="text-secondary text-2xl" />
          <div className="text-2xl sm:text-3xl font-bold font-headline text-primary">
            {n(totalTasks)}
          </div>
          <div className="text-sm text-primary/70 mt-1">{t("statTasks")}</div>
        </div>
        <div className="bg-white rounded-xl p-4 sm:p-6 border border-primary/5 shadow-sm">
          <MdTrendingUp className="text-secondary text-2xl" />
          <div className="text-lg sm:text-2xl font-bold font-headline text-primary truncate">
            {top ? taskText.category(top._id) : "—"}
          </div>
          <div className="text-sm text-primary/70 mt-1">{t("statTop")}</div>
        </div>
        <div className="bg-primary rounded-xl p-4 sm:p-6 border border-primary shadow-sm">
          <MdOpenInNew className="text-secondary text-2xl" />
          <div className="text-2xl sm:text-3xl font-bold font-headline text-white">
            {n(Object.values(stats).reduce((s, c) => s + c.open, 0))}
          </div>
          <div className="text-sm text-white/70 mt-1">{t("statOpen")}</div>
        </div>
      </div>

      
      <div className="bg-white rounded-xl border border-primary/5 shadow-sm overflow-hidden">
        <div className="px-4 sm:px-6 py-4 border-b border-primary/5 flex items-center justify-between">
          <h2 className="font-bold text-primary">{t("allCategories")}</h2>
          <span className="text-xs text-primary/70">
            {t("categoryCount", { count: categories.length })}
          </span>
        </div>
        {loading ? (
          <div className="px-4 sm:px-6 py-12 text-center text-primary/70">
            {t("loading")}
          </div>
        ) : (
          <div className="divide-y divide-primary/5">
            {categories.map((cat) => {
              const data = stats[cat.name];
              const count = data?.count ?? 0;
              const open = data?.open ?? 0;
              const pct =
                totalTasks > 0 ? Math.round((count / totalTasks) * 100) : 0;
              return (
                <div
                  key={cat._id}
                  className="px-4 sm:px-6 py-4 sm:py-5 flex items-center gap-3 sm:gap-5 hover:bg-slate-50 transition-colors"
                >
                  <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-xl bg-secondary/10 flex items-center justify-center shrink-0">
                    {(() => { const Icon = iconMap[cat.icon] ?? MdCategory; return <Icon className="text-base text-secondary" />; })()}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between mb-1.5 gap-2">
                      <p className="font-bold text-primary truncate">
                        {taskText.category(cat.name)}
                      </p>
                      <div className="flex items-center gap-2 sm:gap-4 text-xs sm:text-sm shrink-0">
                        <span className="text-primary/70">{t("tasks", { count })}</span>
                        <span className="text-secondary font-semibold">
                          {t("open", { count: n(open) })}
                        </span>
                      </div>
                    </div>
                    <div className="h-1.5 bg-primary/5 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-secondary rounded-full transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <p className="text-xs text-primary/70 mt-1">
                      {t("pctOfAll", { pct: n(pct) })}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      onClick={() => openEdit(cat)}
                      aria-label={t("editAria", { name: taskText.category(cat.name) })}
                      disabled={readOnly}
                      title={readOnly ? readOnlyTitle : undefined}
                      className="disabled:opacity-40 disabled:cursor-not-allowed p-2 rounded-lg hover:bg-primary/5 text-primary/70 hover:text-primary transition-colors"
                    >
                      <MdEdit className="text-sm" />
                    </button>
                    <button
                      onClick={() => handleDelete(cat)}
                      aria-label={t("deleteAria", { name: taskText.category(cat.name) })}
                      disabled={readOnly}
                      title={readOnly ? readOnlyTitle : undefined}
                      className="disabled:opacity-40 disabled:cursor-not-allowed p-2 rounded-lg hover:bg-red-50 text-primary/70 hover:text-red-500 transition-colors"
                    >
                      <MdDelete className="text-sm" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md p-6 space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-lg text-primary">
                {editTarget ? t("editTitle") : t("add")}
              </h2>
              <button
                onClick={() => setShowModal(false)}
                className="text-primary/70 hover:text-primary"
              >
                <MdClose className="text-sm" />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label htmlFor="category-name" className="block text-sm font-medium text-primary mb-1">
                  {t("name")}
                </label>
                <input
                  id="category-name"
                  type="text"
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder={t("namePlaceholder")}
                  className="w-full border border-primary/20 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-secondary/40"
                />
              </div>

              <div>
                <p id="category-icon-label" className="block text-sm font-medium text-primary mb-2">
                  {t("icon")}
                </p>
                <div role="group" aria-labelledby="category-icon-label" className="grid grid-cols-5 gap-2">
                  {ICON_OPTIONS.map((icon) => (
                    <button
                      key={icon}
                      type="button"
                      onClick={() => setFormIcon(icon)}
                      className={`p-2 rounded-lg border flex items-center justify-center transition-colors ${
                        formIcon === icon
                          ? "border-secondary bg-secondary/10 text-secondary"
                          : "border-primary/10 hover:border-secondary/40 text-primary/70"
                      }`}
                      title={icon.replace(/_/g, " ")}
                      aria-label={icon.replace(/_/g, " ")}
                      aria-pressed={formIcon === icon}
                    >
                      {(() => { const Icon = iconMap[icon] ?? MdCategory; return <Icon className="text-secondary text-xl" />; })()}
                    </button>
                  ))}
                </div>
              </div>

              {error && <p className="text-red-700 text-sm">{error}</p>}
            </div>

            <div className="flex gap-3 pt-1">
              <button
                onClick={() => setShowModal(false)}
                className="flex-1 border border-primary/20 text-primary rounded-lg py-2.5 text-sm font-medium hover:bg-primary/5 transition-colors"
              >
                {t("cancel")}
              </button>
              <button
                onClick={handleSave}
                disabled={saving}
                className="flex-1 bg-primary text-white rounded-lg py-2.5 text-sm font-semibold hover:bg-primary/90 transition-colors disabled:opacity-60"
              >
                {saving
                  ? t("saving")
                  : editTarget
                    ? t("saveChanges")
                    : t("add")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}



