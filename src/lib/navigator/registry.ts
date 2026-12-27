import { z } from "zod";
import { TASK_CATEGORIES } from "@/lib/constants";
import { isAdminRole } from "@/lib/roles";

/**
 * The AI navigator can do exactly what is in this file, and nothing else (roadmap 5.8). Every action is
 * navigation or focus: go to a page, scroll to a section, open an informational dialog, put the cursor in a
 * field, set a list filter. None of them submits, approves, pays, withdraws, deletes or changes data; those stay
 * ordinary buttons the user presses. The model's tool definitions are built from these tables, the server checks
 * every action against them and the user's role, and the browser only runs what passed.
 */
export type NavRole = "public" | "worker" | "buyer" | "admin";

export const navRoleOf = (role: string | null | undefined): NavRole =>
  role === "worker" ? "worker" : role === "buyer" ? "buyer" : isAdminRole(role) ? "admin" : "public";

export interface RouteEntry {
  path: string;
  /** Who may be sent here. "public" pages are open to everyone, including signed-in users. */
  roles: NavRole[];
  title: string;
  /** English and Bangla words that point at the page; used by the offline fallback and shown to the model. */
  keywords: string[];
}

const everyone: NavRole[] = ["public", "worker", "buyer", "admin"];

export const ROUTES: RouteEntry[] = [
  { path: "/", roles: everyone, title: "Home", keywords: ["home", "landing", "main page", "হোম", "প্রথম পাতা"] },
  { path: "/tasks", roles: ["public", "buyer", "admin"], title: "Browse tasks (public)", keywords: ["browse tasks", "find tasks", "task list", "টাস্ক খুঁজুন", "টাস্ক"] },
  { path: "/leaderboard", roles: everyone, title: "Leaderboard", keywords: ["leaderboard", "top workers", "ranking", "rankings", "top ten", "লিডারবোর্ড", "র‍্যাংকিং"] },
  { path: "/how-it-works", roles: everyone, title: "How it works", keywords: ["how it works", "how does", "কীভাবে কাজ করে"] },
  { path: "/faq", roles: everyone, title: "FAQ", keywords: ["faq", "questions", "সাধারণ প্রশ্ন"] },
  { path: "/help", roles: everyone, title: "Help centre", keywords: ["help", "help centre", "help center", "সাহায্য"] },
  { path: "/contact", roles: everyone, title: "Contact", keywords: ["contact", "যোগাযোগ"] },
  { path: "/support", roles: everyone, title: "Support", keywords: ["support", "ticket", "সহায়তা"] },
  { path: "/blog", roles: everyone, title: "Blog", keywords: ["blog", "ব্লগ"] },
  { path: "/about", roles: everyone, title: "About", keywords: ["about", "আমাদের সম্পর্কে"] },
  { path: "/login", roles: ["public"], title: "Log in", keywords: ["log in", "login", "sign in", "লগ ইন", "সাইন ইন"] },
  { path: "/register", roles: ["public"], title: "Sign up", keywords: ["sign up", "register", "create account", "সাইন আপ", "নিবন্ধন"] },

  { path: "/worker/dashboard", roles: ["worker"], title: "Worker dashboard", keywords: ["dashboard", "my dashboard", "overview", "ড্যাশবোর্ড"] },
  { path: "/worker/tasks", roles: ["worker"], title: "Browse tasks", keywords: ["browse tasks", "find tasks", "find work", "available tasks", "টাস্ক খুঁজুন", "কাজ খুঁজুন"] },
  { path: "/worker/submissions", roles: ["worker"], title: "My submissions", keywords: ["my submissions", "submissions", "my work", "pending submissions", "আমার জমা", "জমা"] },
  { path: "/worker/earnings", roles: ["worker"], title: "Earnings", keywords: ["earnings", "how much did i earn", "income", "my coins", "আয়"] },
  { path: "/worker/withdrawals", roles: ["worker"], title: "Withdrawals", keywords: ["withdrawals", "withdraw", "cash out", "payout", "pending withdrawals", "উত্তোলন", "টাকা তুলুন"] },
  { path: "/worker/messages", roles: ["worker"], title: "Messages", keywords: ["messages", "chat", "inbox", "বার্তা", "চ্যাট"] },
  { path: "/worker/verification", roles: ["worker"], title: "Verification", keywords: ["verification", "verify", "payout details", "যাচাই"] },
  { path: "/worker/profile", roles: ["worker"], title: "My profile", keywords: ["profile", "my profile", "প্রোফাইল"] },
  { path: "/worker/settings", roles: ["worker"], title: "Settings", keywords: ["settings", "preferences", "সেটিংস"] },

  { path: "/buyer/dashboard", roles: ["buyer"], title: "Buyer dashboard", keywords: ["dashboard", "my dashboard", "overview", "ড্যাশবোর্ড"] },
  { path: "/buyer/tasks", roles: ["buyer"], title: "My tasks", keywords: ["my tasks", "tasks i posted", "আমার টাস্ক"] },
  { path: "/buyer/tasks/new", roles: ["buyer"], title: "Post a task", keywords: ["post a task", "new task", "create task", "task form", "open the task form", "টাস্ক পোস্ট", "নতুন টাস্ক"] },
  { path: "/buyer/tasks/bulk", roles: ["buyer"], title: "Post many tasks from a CSV", keywords: ["bulk", "csv", "many tasks", "upload tasks"] },
  { path: "/buyer/submissions", roles: ["buyer"], title: "Review submissions", keywords: ["review submissions", "pending submissions", "submissions to review", "জমা পর্যালোচনা"] },
  { path: "/buyer/disputes", roles: ["buyer"], title: "Disputes", keywords: ["disputes", "dispute", "বিরোধ"] },
  { path: "/buyer/messages", roles: ["buyer"], title: "Messages", keywords: ["messages", "chat", "inbox", "বার্তা"] },
  { path: "/buyer/coins", roles: ["buyer"], title: "Buy coins", keywords: ["buy coins", "top up", "add coins", "recharge", "কয়েন কিনুন"] },
  { path: "/buyer/payments", roles: ["buyer"], title: "Payment history", keywords: ["payment history", "payments", "invoices", "পেমেন্টের ইতিহাস"] },
  { path: "/buyer/developer", roles: ["buyer"], title: "API and webhooks", keywords: ["api", "api key", "api keys", "webhook", "webhooks", "developer", "connect claude", "mcp", "এপিআই", "ওয়েবহুক"] },
  { path: "/buyer/profile", roles: ["buyer"], title: "My profile", keywords: ["profile", "my profile", "প্রোফাইল"] },

  { path: "/admin/dashboard", roles: ["admin"], title: "Admin dashboard", keywords: ["dashboard", "admin", "ড্যাশবোর্ড"] },
  { path: "/admin/users", roles: ["admin"], title: "Manage users", keywords: ["users", "manage users", "ব্যবহারকারী"] },
  { path: "/admin/tasks", roles: ["admin"], title: "Manage tasks", keywords: ["tasks", "manage tasks"] },
  { path: "/admin/submissions", roles: ["admin"], title: "Submissions", keywords: ["submissions"] },
  { path: "/admin/withdrawals", roles: ["admin"], title: "Withdrawals", keywords: ["withdrawals", "payout requests", "উত্তোলন"] },
  { path: "/admin/disputes", roles: ["admin"], title: "Disputes", keywords: ["disputes", "বিরোধ"] },
  { path: "/admin/fraud", roles: ["admin"], title: "Fraud flags", keywords: ["fraud", "flags", "জালিয়াতি"] },
  { path: "/admin/payments", roles: ["admin"], title: "Payments", keywords: ["payments", "পেমেন্ট"] },
  { path: "/admin/ledger", roles: ["admin"], title: "Coin ledger", keywords: ["ledger", "coin ledger", "coin movements", "adjust coins", "change balance", "trial balance", "লেজার", "কয়েন লেজার"] },
  { path: "/admin/audit", roles: ["admin"], title: "Audit log", keywords: ["audit", "audit log"] },
  { path: "/admin/stats", roles: ["admin"], title: "Analytics", keywords: ["analytics", "stats", "statistics", "বিশ্লেষণ"] },
  { path: "/admin/categories", roles: ["admin"], title: "Categories", keywords: ["categories", "ক্যাটাগরি"] },
  { path: "/admin/outbox", roles: ["admin"], title: "Outbox", keywords: ["outbox"] },
  { path: "/admin/support", roles: ["admin"], title: "Support tickets and feedback", keywords: ["support", "tickets", "help feedback", "সাপোর্ট"] },
  { path: "/admin/settings", roles: ["admin"], title: "Limits and levels", keywords: ["settings", "limits", "earning caps", "withdrawal limits", "trust levels", "সীমা", "লেভেল"] },
  { path: "/admin/referrals", roles: ["admin"], title: "Referral programme and its cost", keywords: ["referrals", "referral", "invitations", "invited users", "রেফারেল"] },
  { path: "/admin/ai-spend", roles: ["admin"], title: "AI spend", keywords: ["ai spend", "ai cost", "ai budget", "এআই খরচ"] },
];

/** Element ids a page really has (`id="..."` in the page), by route. */
export const SECTIONS: Record<string, string[]> = {
  "/leaderboard": ["top-ten", "full-rankings"],
  "/worker/withdrawals": ["request-withdrawal", "withdrawal-history"],
  "/buyer/dashboard": ["task-activity", "submissions-to-review"],
};

/** Informational dialogs only. Opening one never changes data. */
export const MODALS = ["navigator-help"] as const;
export type ModalId = (typeof MODALS)[number];

/** Fields the cursor can be put in (element id `nav-field-<name>`). */
export const FIELDS: Record<string, string[]> = {
  "/worker/tasks": ["search"],
  "/tasks": ["search"],
};

/** List filters a page listens for, and the values they take. */
export const FILTERS: Record<string, Record<string, "text" | "category">> = {
  "/worker/tasks": { search: "text", category: "category" },
  "/tasks": { search: "text", category: "category" },
};

export const routeEntry = (path: string) => ROUTES.find((r) => r.path === path);
export const routesFor = (role: NavRole) => ROUTES.filter((r) => r.roles.includes(role));
export const canUseRoute = (path: string, role: NavRole) => Boolean(routeEntry(path)?.roles.includes(role));

const routeField = z.string().max(80);

export const actionSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("navigate"), route: routeField }),
  z.object({ type: z.literal("scroll_to_section"), route: routeField, sectionId: z.string().max(60) }),
  z.object({ type: z.literal("open_modal"), modalId: z.string().max(60) }),
  z.object({ type: z.literal("close_modal") }),
  z.object({ type: z.literal("focus_field"), route: routeField, field: z.string().max(60) }),
  z.object({ type: z.literal("set_filter"), route: routeField, name: z.string().max(40), value: z.string().max(100) }),
]);
export type NavAction = z.infer<typeof actionSchema>;
export const ACTION_TYPES = ["navigate", "scroll_to_section", "open_modal", "close_modal", "focus_field", "set_filter"] as const;

export type Verdict = { ok: true; action: NavAction } | { ok: false; reason: string };

/** One action against the tables and the user's role. Anything off the tables is refused. */
export function validateAction(raw: unknown, role: NavRole): Verdict {
  const parsed = actionSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, reason: "not an action in the registry" };
  const a = parsed.data;
  switch (a.type) {
    case "navigate":
      return canUseRoute(a.route, role) ? { ok: true, action: a } : { ok: false, reason: `route not allowed: ${a.route}` };
    case "scroll_to_section":
      if (!canUseRoute(a.route, role)) return { ok: false, reason: `route not allowed: ${a.route}` };
      return SECTIONS[a.route]?.includes(a.sectionId) ? { ok: true, action: a } : { ok: false, reason: `unknown section: ${a.sectionId}` };
    case "open_modal":
      return (MODALS as readonly string[]).includes(a.modalId) ? { ok: true, action: a } : { ok: false, reason: `unknown modal: ${a.modalId}` };
    case "close_modal":
      return { ok: true, action: a };
    case "focus_field":
      if (!canUseRoute(a.route, role)) return { ok: false, reason: `route not allowed: ${a.route}` };
      return FIELDS[a.route]?.includes(a.field) ? { ok: true, action: a } : { ok: false, reason: `unknown field: ${a.field}` };
    case "set_filter": {
      if (!canUseRoute(a.route, role)) return { ok: false, reason: `route not allowed: ${a.route}` };
      const kind = FILTERS[a.route]?.[a.name];
      if (!kind) return { ok: false, reason: `unknown filter: ${a.name}` };
      if (kind === "category" && a.value !== "" && !TASK_CATEGORIES.includes(a.value)) return { ok: false, reason: `unknown category: ${a.value}` };
      return { ok: true, action: a };
    }
  }
}

export const MAX_PLAN_STEPS = 6;

/** A model's whole answer: keep what passes, drop the rest, cap the length. */
export function validatePlan(raw: unknown[], role: NavRole): { actions: NavAction[]; dropped: string[] } {
  const actions: NavAction[] = [];
  const dropped: string[] = [];
  for (const item of raw) {
    const v = validateAction(item, role);
    if (v.ok && actions.length < MAX_PLAN_STEPS) actions.push(v.action);
    else dropped.push(v.ok ? "too many steps" : v.reason);
  }
  return { actions, dropped };
}

/**
 * Adds the step that opens a page where a plan needs one. scroll_to_section, focus_field and set_filter name their page,
 * so a plan is complete without it. Some models give only one step per answer, and the browser cannot scroll to a section
 * of a page that is not open. Takes validated steps, so it only opens pages the role may use.
 */
export function openPages(actions: NavAction[], currentRoute: string): NavAction[] {
  const plan: NavAction[] = [];
  let page = currentRoute;
  for (const a of actions) {
    const steps: NavAction[] = "route" in a && a.type !== "navigate" && a.route !== page ? [{ type: "navigate", route: a.route }, a] : [a];
    // Never the page alone: a step that no longer fits is left out together with the page it needs.
    if (plan.length + steps.length > MAX_PLAN_STEPS) break;
    plan.push(...steps);
    if ("route" in a) page = a.route;
  }
  return plan;
}

/**
 * The offline fallback: pages whose keywords appear in the text, best first. Used when the model is
 * unavailable or unsure, so the box still gets someone to the right page.
 */
export function closestRoutes(text: string, role: NavRole, limit = 3): RouteEntry[] {
  const q = text.toLowerCase();
  const scored = routesFor(role)
    .map((r) => ({ r, score: r.keywords.reduce((n, k) => (q.includes(k.toLowerCase()) ? n + k.length : n), 0) }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map((x) => x.r);
}
