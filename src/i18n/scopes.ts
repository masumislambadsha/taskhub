/**
 * Message namespaces that only one part of the app uses. The root layout sends every other namespace to
 * every page; the layout of each route group sends its own namespaces on top (see ScopedMessages), so a
 * page does not carry the text of screens it cannot show (about 40 KB of the 110 KB of English text on
 * a worker page). `scopes.test.ts` fails if a client component outside a scope's folders reads a
 * namespace of that scope, so a namespace cannot silently go missing.
 */
export const MESSAGE_SCOPES = {
  admin: {
    folders: ["src/app/(admin)/", "src/components/admin/"],
    namespaces: [
      "adminDashboard", "adminOutbox", "adminTasks", "adminWorkerApplications", "adminFraud", "adminAudit", "adminLedger",
      "adminSubmissions", "adminActivity", "adminProfile", "adminCategories", "adminUsers", "adminStats",
      "adminPaymentEvents", "adminPayments", "adminDisputes", "adminSupport", "adminSettings", "adminAiSpend", "adminReferrals", "adminLayout",
    ],
  },
  adminMfa: {
    folders: ["src/app/(admin-mfa)/"],
    namespaces: ["adminSecurity"],
  },
  public: {
    folders: ["src/app/(public)/"],
    namespaces: [
      "landing", "footer", "publicTasks", "publicTask", "leaderboard", "contact", "support", "faqPage", "howItWorks",
      "about", "help", "blog",
    ],
  },
  buyer: {
    folders: ["src/app/(buyer)/"],
    namespaces: [
      "buyerTasks", "buyerTask", "countdown", "buyerSubmissions", "buyerCoins", "buyerPayments", "buyerDisputes",
      "buyerProfile", "buyerDeveloper", "taskSuccess", "bulkTasks", "editTask", "newTask",
    ],
  },
} as const;

export type MessageScope = keyof typeof MESSAGE_SCOPES;

const SCOPED = new Set<string>(Object.values(MESSAGE_SCOPES).flatMap((s) => s.namespaces));

type Messages = Record<string, unknown>;

/** What the root layout sends: everything except the namespaces of a scope. */
export function rootMessages(all: Messages): Messages {
  return Object.fromEntries(Object.entries(all).filter(([ns]) => !SCOPED.has(ns)));
}

/** What a route group's layout adds. */
export function scopeMessages(all: Messages, scope: MessageScope): Messages {
  return Object.fromEntries(MESSAGE_SCOPES[scope].namespaces.filter((ns) => ns in all).map((ns) => [ns, all[ns]]));
}
