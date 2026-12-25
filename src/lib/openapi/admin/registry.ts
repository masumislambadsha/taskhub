import { z } from "zod";
import { economySchema } from "@/lib/app-settings";
import { prizeSchema } from "@/lib/gamification/prizes";
import { USER_ROLES } from "@/lib/roles";
import { coinAdjustmentSchema } from "@/lib/validators/coin-adjustment";
import { groupAnswerSchema, groupBanSchema } from "@/lib/validators/fraud-group";
import { REFERRAL_STATUSES } from "@/models/Referral";

/**
 * The admin API (`/api/v1/admin/*`), described for the people who run the platform. It is deliberately NOT part of the
 * public OpenAPI document (`src/lib/openapi/registry.ts` lists `/api/v1/admin/` in `INTERNAL_PREFIXES`, so the public
 * test never asks for these routes, and `docs/openapi.json` and `/api/docs` never show them). This registry feeds
 * `docs/openapi-admin.json` only; nothing under `src/app` imports it (a test checks that).
 *
 * `admin.test.ts` fails when a route file has no entry here, when an entry has no route, when the access level or
 * step-up requirement written here differs from the `requireAdmin(...)` call in the route, when a route answers with an
 * error code that is not listed, when the committed JSON is out of date, and when `docs/security-routes.md` says
 * something different about a route.
 */

/**
 * - `read`: any admin, including the read-only demo admin.
 * - `write`: a full admin only; the demo admin gets 403 `DEMO_READ_ONLY`. (Also used for reads of personal data, such
 *   as the audit log, which the demo admin must not see.)
 * - `enroll`: a full admin, for setting up or proving two-factor itself (so it cannot require a step-up code).
 */
export type AdminAccess = "read" | "write" | "enroll";
/** `always`: a code entered in the last 15 minutes. `apply`: only when the request really changes data (`?apply=1`). */
export type StepUp = "never" | "always" | "apply";

export interface AdminOperation {
  tag: string;
  summary: string;
  access: AdminAccess;
  stepUp?: StepUp;
  /** JSON request body, from the Zod schema the route validates with where one exists, else written to match the route's checks. */
  body?: z.ZodType;
  query?: Record<string, string>;
  /** Error `code`s the handler itself answers with, by status. The guard's own answers (401, 403, 503) are added by the builder. */
  errors?: Record<number, string[]>;
  /** The audit-log actions this operation writes. Empty or missing: it writes none (a read, or a change that is not audited). */
  audit?: string[];
  /** The success answer as JSON (written from the route's code); left out means "JSON, shape not promised". */
  response?: z.ZodType;
  /** A non-JSON success answer. */
  contentType?: string;
  notes?: string;
}

const ok = z.strictObject({ ok: z.literal(true) });
const reason = z.string().trim().min(5).max(300);
const code = z.object({ code: z.string().max(32).describe("A 6-digit code from the authenticator app, or a recovery code.") });
const nameIcon = z.object({ name: z.string().trim().min(1), icon: z.string().optional() });

/** Query parameters of the audit log list and export (`src/lib/audit-query.ts`). */
const AUDIT_QUERY = {
  actor: "Only entries by this user id.",
  action: "An action such as `user.suspend`, or a family such as `withdrawal` (matches `withdrawal.*`).",
  targetType: "Only entries about this kind of object (`user`, `task`, `setting`, ...).",
  target: "Only entries about this object id.",
  from: "Earliest time (ISO 8601).",
  to: "Latest time. A bare date (`2026-12-01`) means the whole day.",
};

const settingsPut = z.strictObject({ settings: economySchema, version: z.number().int().min(0).describe("The `version` from the last GET. A stale one is a 409."), reason });
const settingsDelete = z.strictObject({ version: z.number().int().min(0), reason });
const prizesPut = z.strictObject({ settings: prizeSchema, version: z.number().int().min(0), reason });

export const ADMIN_OPERATIONS: Record<string, AdminOperation> = {
  // ---- two-factor (every other admin call needs these first)
  "GET /api/v1/admin/mfa/status": { tag: "Two-factor", summary: "Whether this admin session has enrolled and proved two-factor", access: "enroll", response: z.strictObject({ enrolled: z.boolean(), setupStarted: z.boolean().describe("A key was handed out and no code from it was entered yet."), verified: z.boolean(), stepUpFresh: z.boolean(), passkeys: z.number() }), notes: "`verified`: a code was entered in this login. `stepUpFresh`: a code was entered in the last 15 minutes." },
  "GET /api/v1/admin/mfa/passkeys": { tag: "Two-factor", summary: "Your passkeys", access: "write", notes: "Answer: `{ passkeys: [{ _id, name, createdAt, lastUsedAt }] }`." },
  "POST /api/v1/admin/mfa/passkeys/options": { tag: "Two-factor", summary: "Start adding a passkey", access: "write", stepUp: "always", errors: { 403: ["MFA_SETUP_REQUIRED"] }, notes: "Answers the WebAuthn creation options." },
  "POST /api/v1/admin/mfa/passkeys": { tag: "Two-factor", summary: "Add the passkey the browser made", access: "write", stepUp: "always", body: z.object({ name: z.string().min(1).max(60), response: z.looseObject({ id: z.string() }) }), errors: { 403: ["MFA_SETUP_REQUIRED"], 400: ["VALIDATION_FAILED", "PASSKEY_FAILED", "PASSKEY_LIMIT"] }, audit: ["mfa.passkey_add"] },
  "DELETE /api/v1/admin/mfa/passkeys/{id}": { tag: "Two-factor", summary: "Remove one of your passkeys", access: "write", stepUp: "always", errors: { 404: ["NOT_FOUND"] }, audit: ["mfa.passkey_remove"] },
  "POST /api/v1/admin/mfa/passkeys/challenge": { tag: "Two-factor", summary: "Start the two-factor step with a passkey", access: "enroll", errors: { 404: ["NOT_FOUND"] }, notes: "Answers the WebAuthn request options." },
  "POST /api/v1/admin/mfa/passkeys/verify": { tag: "Two-factor", summary: "Check the passkey's answer: verifies the login and renews the step-up", access: "enroll", errors: { 400: ["VALIDATION_FAILED"], 401: ["PASSKEY_FAILED"] } },
  "POST /api/v1/admin/mfa/setup": { tag: "Two-factor", summary: "Start two-factor enrollment", access: "enroll", errors: { 409: ["MFA_ALREADY_SET_UP"] }, response: z.strictObject({ manualKey: z.string(), otpauthUri: z.string(), qrDataUrl: z.string() }), notes: "Nothing counts until a code is confirmed at `/mfa/enable`." },
  "POST /api/v1/admin/mfa/enable": { tag: "Two-factor", summary: "Confirm enrollment with a code from the authenticator app", access: "enroll", body: code, errors: { 400: ["VALIDATION_FAILED", "MFA_CODE_WRONG"], 409: ["MFA_ALREADY_SET_UP", "MFA_SETUP_NOT_STARTED"] }, audit: ["mfa.enroll"], response: z.strictObject({ recoveryCodes: z.array(z.string()) }), notes: "The recovery codes are returned once. A wrong code is a 400. Rate limited per user (429 with `Retry-After`)." },
  "POST /api/v1/admin/mfa/verify": { tag: "Two-factor", summary: "Prove two-factor for this login, or refresh the 15-minute step-up", access: "enroll", body: code, errors: { 400: ["VALIDATION_FAILED"], 401: ["MFA_CODE_WRONG"], 403: ["MFA_SETUP_REQUIRED"], 429: ["MFA_LOCKED"] }, audit: ["mfa.recovery_used (only when a recovery code was used)"], response: z.strictObject({ ok: z.literal(true), recoveryCodesLeft: z.number().int() }), notes: "The same call serves the sign-in check and the step-up. Five wrong codes in 15 minutes lock verification for 15 minutes (429 `MFA_LOCKED`, `Retry-After`, `retryAfterSeconds`)." },

  // ---- overview and reports
  "GET /api/v1/admin/stats": { tag: "Overview", summary: "Platform totals for the dashboard", access: "read" },
  "GET /api/v1/admin/ai-spend": { tag: "Overview", summary: "AI usage and recorded cost for the last 30 days, per feature and per day", access: "read", notes: "Holds no personal data." },
  "GET /api/v1/admin/referrals": { tag: "Overview", summary: "The referral programme: counts by status, block reasons, cost in coins, and the invited people, 25 per page", access: "read", query: { status: `One of ${REFERRAL_STATUSES.join(", ")}.`, page: "Page number from 1." }, errors: { 400: ["VALIDATION_FAILED"] }, notes: "Newest first. Names, but no email addresses. `coins` counts both people of an invitation; `paidThisMonth` is the calendar month in UTC, like the monthly cap." },
  "GET /api/v1/admin/ledger/overview": { tag: "Ledger", summary: "The balance of every kind of account and the last check of the books", access: "read", notes: "Answer: `{ balance: { rows, total, waiting }, lastCheck }`. `total` is 0 while the books balance; `waiting` counts coins of accounts from before the ledger. `lastCheck` is null until a check ran." },
  "GET /api/v1/admin/ledger/transactions": { tag: "Ledger", summary: "The journal, newest first, 25 per page", access: "read", query: { account: "Only movements of this account: `user:<id>`, `escrow:task:<id>` or a system account such as `system:promotions`.", type: "One or more kinds of movement, separated by commas.", from: "First day in Dhaka (`YYYY-MM-DD`).", to: "Last day in Dhaka, included.", cursor: "`nextCursor` of the page before." }, errors: { 400: ["VALIDATION_FAILED"] }, notes: "Answer: `{ items, nextCursor, account, user }`. `user` is filled when `account` is a user's. The demo admin gets the email masked and no remarks of admins." },
  "GET /api/v1/admin/ledger/reconcile": { tag: "Ledger", summary: "Recompute every ledger balance from the journal and report differences", access: "read", notes: "Read only." },
  "POST /api/v1/admin/ledger/reconcile": { tag: "Ledger", summary: "Run the same check and store its result", access: "write", response: z.strictObject({ ok: z.boolean(), mismatches: z.number().int() }), notes: "Changes no balance. The dashboard's warning follows the last stored check. A mismatch is also written to the audit log (`ledger.reconcile_mismatch`), as in the daily check." },
  "POST /api/v1/admin/ledger/open": { tag: "Ledger", summary: "Open every user and active task in the coin ledger (dry run by default)", access: "write", stepUp: "apply", query: { apply: "`1` to write. Without it the call is a dry run that changes nothing and needs no step-up.", limit: "Process at most this many accounts (a positive integer)." }, errors: { 400: ["INVALID_LIMIT"] }, audit: ["ledger.open (only with apply=1)"] },
  "GET /api/v1/admin/debug-error": { tag: "Overview", summary: "Raise a test error to prove error reporting works", access: "write", notes: "Always answers 500 after sending an event to Sentry. It counts as a write, so the demo admin is refused." },

  // ---- audit
  "GET /api/v1/admin/audit": { tag: "Audit", summary: "The audit log, newest first, 25 per page", access: "write", query: { ...AUDIT_QUERY, page: "Page number from 1." }, notes: "The log holds admin IP addresses, so the demo admin does not get it. Answer: `{ entries, total, page, pages }`." },
  "GET /api/v1/admin/audit/export": { tag: "Audit", summary: "Export the audit log as CSV (up to 10,000 rows, newest first)", access: "write", query: AUDIT_QUERY, contentType: "text/csv", notes: "Columns: time, actor, role, action, target_type, target_id, before, after, reason, ip, request_id." },
  "GET /api/v1/admin/audit/verify": { tag: "Audit", summary: "Compare each ended day of the audit log with its stored fingerprint", access: "write", notes: "A fingerprint (SHA-256) is taken about an hour after each Dhaka day ends. Answer: `{ days, from, to, changed: [{ date, sealed, now }], olderThanFirst }`. Refused to the demo admin, like the log." },

  // ---- users
  "GET /api/v1/admin/users": { tag: "Users", summary: "List users, 15 per page", access: "read", query: { page: "Page number from 1.", role: `One of ${USER_ROLES.join(", ")}.`, status: "`active` or `suspended`.", q: "Part of a name or email address. The demo admin searches names only." } },
  "PATCH /api/v1/admin/users/{id}": { tag: "Users", summary: "Change a user's role or suspend or reactivate the account", access: "write", stepUp: "always", body: z.object({ role: z.enum(USER_ROLES as [string, ...string[]]).optional(), status: z.enum(["active", "suspended"]).optional() }).describe("At least one of `role` and `status`."), errors: { 400: ["INVALID_JSON", "INVALID_ROLE", "INVALID_STATUS", "NOTHING_TO_UPDATE", "CANNOT_CHANGE_SELF"], 404: ["NOT_FOUND"] }, audit: ["user.role_change", "user.suspend", "user.unsuspend"], notes: "An admin cannot change their own account, so the only admin cannot lock themselves out." },
  "DELETE /api/v1/admin/users/{id}": { tag: "Users", summary: "Delete a user", access: "write", stepUp: "always", errors: { 400: ["CANNOT_DELETE_SELF"] }, audit: ["user.delete"], response: ok, notes: "Coins the user holds are first moved to `system:forfeited` in the same transaction, so the ledger stays balanced. Escrow held for their tasks is not touched." },
  "POST /api/v1/admin/users/{id}/coins": { tag: "Users", summary: "Add coins to a user's balance or take some away", access: "write", stepUp: "always", body: coinAdjustmentSchema, errors: { 400: ["CANNOT_ADJUST_SELF", "REASON_REQUIRED", "VALIDATION_FAILED"], 404: ["NOT_FOUND"], 409: ["USER_INSUFFICIENT_COINS", "IDEMPOTENCY_KEY_REUSED"] }, audit: ["coins.adjust"], response: z.strictObject({ ok: z.literal(true), coins: z.number().int().describe("The balance after the change.") }), notes: "A ledger transaction against `system:adjustments`. The user gets a notice with the reason. The same `requestId` again changes nothing and answers with the balance." },
  "POST /api/v1/admin/users/lookup": { tag: "Users", summary: "Find a user by email address", access: "write", body: z.object({ email: z.email() }), errors: { 400: ["VALIDATION_FAILED"], 404: ["NOT_FOUND"] }, response: z.strictObject({ id: z.string(), name: z.string() }), notes: "A POST so that the address stays out of URLs and logs. It counts as a write, so the demo admin is refused." },
  "POST /api/v1/admin/users/{id}/mfa-reset": { tag: "Users", summary: "Remove another admin's, or a worker's, two-factor so they can enroll again", access: "write", stepUp: "always", errors: { 400: ["MFA_RESET_SELF"], 404: ["NOT_FOUND", "MFA_NOT_SET_UP"] }, audit: ["mfa.reset"] },

  // ---- tasks and categories
  "GET /api/v1/admin/tasks": { tag: "Tasks", summary: "List tasks, 15 per page", access: "read", query: { page: "Page number from 1.", status: "Only tasks in this status." } },
  "PATCH /api/v1/admin/tasks": { tag: "Tasks", summary: "Block, unblock or end a task", access: "write", body: z.object({ id: z.string().describe("The task id."), status: z.enum(["open", "blocked", "archived"]).describe("`blocked` hides the task until it is `open` again. `archived` ends it and returns the coins for its unfilled slots."), reason: z.string().max(500).optional().describe("Required (5 characters or more) for `blocked` and `archived`. The buyer is told.") }), errors: { 400: ["VALIDATION_FAILED", "REASON_REQUIRED"], 404: ["NOT_FOUND"], 409: ["TASK_FINISHED"] }, audit: ["task.status_change"], notes: "The task id is in the body, not the path. `open` on a task whose slots are all taken gives `closed`. A finished task (its coins went back) is a 409." },
  "GET /api/v1/admin/categories": { tag: "Categories", summary: "List task categories", access: "read" },
  "POST /api/v1/admin/categories": { tag: "Categories", summary: "Create a category", access: "write", body: nameIcon, errors: { 400: ["NAME_REQUIRED"], 409: ["CATEGORY_EXISTS"] }, audit: ["category.create"], response: z.looseObject({ category: z.looseObject({}) }), notes: "Answers 201 with `{ category }`." },
  "PATCH /api/v1/admin/categories/{id}": { tag: "Categories", summary: "Rename a category or change its icon", access: "write", body: nameIcon, errors: { 400: ["NAME_REQUIRED"], 404: ["NOT_FOUND"] }, audit: ["category.update"] },
  "DELETE /api/v1/admin/categories/{id}": { tag: "Categories", summary: "Delete a category", access: "write", errors: { 404: ["NOT_FOUND"] }, audit: ["category.delete"] },

  // ---- disputes
  "GET /api/v1/admin/disputes": { tag: "Disputes", summary: "The dispute queue, oldest first (200 at most)", access: "read", query: { status: "`all`, or one dispute status. The default is the active ones." } },
  "GET /api/v1/admin/disputes/{id}": { tag: "Disputes", summary: "One dispute with the task, the proof, both statements and both users' history", access: "read", errors: { 404: ["NOT_FOUND"] } },
  "POST /api/v1/admin/disputes/{id}/claim": { tag: "Disputes", summary: "Mark a dispute `under_review` by this admin", access: "write", errors: { 404: ["NOT_FOUND"] }, response: ok, notes: "So two admins do not work the same dispute. A dispute that is already claimed is a 404." },
  "POST /api/v1/admin/disputes/{id}/decide": { tag: "Disputes", summary: "Decide a dispute: pay the worker or refund the buyer", access: "write", stepUp: "always", body: z.object({ winner: z.enum(["worker", "buyer"]), note: z.string().min(10).describe("At least 10 characters; kept with the decision.") }), errors: { 400: ["DISPUTE_DECISION_INVALID", "NOTE_TOO_SHORT"], 404: ["ALREADY_DECIDED"], 409: ["BUYER_MISSING", "WORKER_MISSING", "WORKER_CAN_STILL_ANSWER"] }, audit: ["dispute.decide"], response: z.looseObject({ ok: z.literal(true), winner: z.enum(["worker", "buyer"]), outcome: z.string() }), notes: "Moves coins from escrow in one ledger transaction, once. Deciding twice, or an unknown dispute, is a 404 (`Not found or already decided`). A short note is a 400 and a missing buyer or worker account a 409. So is a decision for the buyer in a check that started without an appeal, while the worker still has time to add their side (`WORKER_CAN_STILL_ANSWER`)." },

  // ---- fraud
  "GET /api/v1/admin/fraud-flags": { tag: "Fraud", summary: "Fraud flags, most severe first (300 at most)", access: "read", query: { status: "`all`, `confirmed` or `dismissed`. The default is `open`." } },
  "PATCH /api/v1/admin/fraud-flags/{id}": { tag: "Fraud", summary: "Confirm or dismiss a flag", access: "write", body: z.object({ status: z.enum(["confirmed", "dismissed"]), from: z.enum(["open", "confirmed"]).optional().describe("The status the flag had when you looked at it. Default: `open`.") }), errors: { 400: ["INVALID_FLAG_STATUS"], 404: ["NOT_FOUND"] }, audit: ["fraud_flag.confirmed", "fraud_flag.dismissed"], notes: "An open flag can be confirmed or dismissed, a confirmed one dismissed (`from: confirmed`). A flag whose status is not `from` any more is a 404." },
  "GET /api/v1/admin/fraud-flags/{id}/group": { tag: "Fraud", summary: "The accounts that an account-level flag links, and what links them", access: "read", errors: { 400: ["FLAG_NOT_A_GROUP"], 404: ["NOT_FOUND"], 409: ["GROUP_TOO_LARGE"] }, response: z.looseObject({ state: z.string().describe("Stands for these accounts and flags. An answer sends it back."), accounts: z.array(z.looseObject({ _id: z.string(), name: z.string(), email: z.string().describe("Masked for the demo admin."), role: z.string(), status: z.string(), coins: z.number().int(), withdrawals: z.object({ count: z.number().int(), coins: z.number().int() }).describe("Open withdrawals that are not frozen yet."), warnedAt: z.string().optional() })), devices: z.object({ shared: z.number().int(), lastUsed: z.string().optional() }), work: z.object({ sent: z.number().int(), approved: z.number().int() }), flags: z.object({ open: z.number().int(), confirmed: z.number().int() }).describe("The account-level flags between these accounts.") }), notes: "Follows every account-level flag that was not dismissed. More than 25 accounts are a 409." },
  "POST /api/v1/admin/fraud-flags/{id}/group": { tag: "Fraud", summary: "Dismiss the flags of a group, or warn its accounts", access: "write", body: groupAnswerSchema, errors: { 400: ["VALIDATION_FAILED", "FLAG_NOT_A_GROUP"], 404: ["NOT_FOUND"], 409: ["GROUP_CHANGED", "GROUP_INCLUDES_YOU", "GROUP_TOO_LARGE"] }, audit: ["fraud_flag.confirmed or fraud_flag.dismissed (per flag)", "fraud_group.dismiss", "fraud_group.warn"], notes: "`dismiss` closes the open and the confirmed flags between the accounts. `warn` sends a notice that names no other account and confirms the open flags; admin accounts and suspended accounts get none. An admin who is in the group can only dismiss it. A warning for a group with no open flag, and a dismissal with no flag left, are a 404." },
  "POST /api/v1/admin/fraud-flags/{id}/ban-group": { tag: "Fraud", summary: "Suspend the linked accounts behind an account-level flag and freeze their open withdrawals", access: "write", stepUp: "always", body: groupBanSchema, errors: { 400: ["VALIDATION_FAILED", "FLAG_NOT_A_GROUP"], 404: ["NOT_FOUND"], 409: ["GROUP_CHANGED", "GROUP_INCLUDES_YOU", "GROUP_TOO_LARGE"] }, audit: ["user.suspend (per account)", "withdrawal.freeze (per withdrawal)", "fraud_flag.confirmed (per flag)", "fraud_group.ban"], notes: "No money moves. Admin accounts are skipped. Refused (409) for a group of more than 25 accounts, one that contains the acting admin, or one that is not the group you were shown; 400 for a flag that does not link accounts." },

  // ---- payments and outbox
  "GET /api/v1/admin/payment-events": { tag: "Payments", summary: "Payment provider events, newest first, 15 per page", access: "read", query: { page: "Page number from 1.", provider: "`stripe`, `bkash` or `sslcommerz`.", ok: "`true` or `false`: only events that were handled well or not." } },
  "POST /api/v1/admin/payment-events/{id}/replay": { tag: "Payments", summary: "Run a stored payment event through the handler again", access: "write", stepUp: "always", errors: { 404: ["NOT_FOUND"], 502: ["REPLAY_FAILED"] }, audit: ["payment.event_replay"], notes: "Safe to repeat: the payment is credited once. It talks to the provider, so it is audited after it finishes, not in a database transaction." },
  "GET /api/v1/admin/outbox": { tag: "Outbox", summary: "Queued notifications (the failed and pending ones, 100 at most) with counts by status", access: "write", query: { status: "`pending`, `sent` or `failed` to look at one status." }, response: z.looseObject({ rows: z.array(z.looseObject({})), counts: z.record(z.string(), z.number().int()) }) },
  "POST /api/v1/admin/outbox/{id}/retry": { tag: "Outbox", summary: "Queue a failed notification again", access: "write", errors: { 404: ["NOT_FOUND"] }, audit: ["outbox.retry"], response: ok, notes: "A row that is not in the `failed` state is a 404." },

  // ---- settings
  "GET /api/v1/admin/settings": { tag: "Settings", summary: "Economy settings (daily earning caps, withdrawal limits, trust-level thresholds) and their version", access: "read" },
  "PUT /api/v1/admin/settings": { tag: "Settings", summary: "Save the economy settings", access: "write", stepUp: "always", body: settingsPut, errors: { 400: ["SETTINGS_INVALID"], 409: ["SETTINGS_CONFLICT"] }, audit: ["settings.economy.update"], notes: "Version-checked: send the `version` you read. A stale one is a 409. A 400 carries `fields` (field name to message). The audit entry is written in the same transaction." },
  "DELETE /api/v1/admin/settings": { tag: "Settings", summary: "Reset the economy settings to the defaults", access: "write", stepUp: "always", body: settingsDelete, errors: { 400: ["SETTINGS_INVALID"], 409: ["SETTINGS_CONFLICT"] }, audit: ["settings.economy.reset"], notes: "Takes a JSON body (`version`, `reason`) like PUT." },
  "GET /api/v1/admin/settings/prizes": { tag: "Settings", summary: "Weekly leaderboard prize settings and their version", access: "read" },
  "PUT /api/v1/admin/settings/prizes": { tag: "Settings", summary: "Save the weekly leaderboard prize settings", access: "write", stepUp: "always", body: prizesPut, errors: { 400: ["SETTINGS_INVALID"], 409: ["SETTINGS_CONFLICT"] }, audit: ["settings.* (see the audit log for the exact action)"], notes: "Version-checked like the economy settings." },
  "DELETE /api/v1/admin/settings/prizes": { tag: "Settings", summary: "Reset the prize settings to the defaults", access: "write", stepUp: "always", body: settingsDelete, errors: { 400: ["SETTINGS_INVALID"], 409: ["SETTINGS_CONFLICT"] }, audit: ["settings.* (see the audit log for the exact action)"] },

  // ---- support
  "GET /api/v1/admin/support/tickets": { tag: "Support", summary: "Support tickets, newest first", access: "read", query: { status: "`open` or `closed`.", page: "Page number from 1." }, notes: "The demo admin reads them with email addresses masked." },
  "GET /api/v1/admin/support/tickets/{id}": { tag: "Support", summary: "One ticket with the help chat the user attached", access: "read", errors: { 404: ["NOT_FOUND"] }, notes: "The demo admin gets the email masked." },
  "PATCH /api/v1/admin/support/tickets/{id}": { tag: "Support", summary: "Open or close a ticket", access: "write", body: z.object({ status: z.enum(["open", "closed"]) }), errors: { 400: ["VALIDATION_FAILED"], 404: ["NOT_FOUND"] }, audit: ["support.ticket_status"] },
  "POST /api/v1/admin/support/tickets/{id}/reply": { tag: "Support", summary: "Reply to an open ticket and notify the user", access: "write", body: z.object({ message: z.string().trim().min(2).max(2000) }), errors: { 400: ["SUPPORT_REPLY_INVALID"], 404: ["NOT_FOUND"], 409: ["TICKET_CLOSED"] }, audit: ["support.ticket_reply (the length only, not the text)"] },
  "GET /api/v1/admin/support/feedback": { tag: "Support", summary: "Help-bot thumbs up and down", access: "read", notes: "Holds no email addresses." },

  // ---- worker verification
  "GET /api/v1/admin/worker-applications": { tag: "Worker verification", summary: "Applications waiting for review, longest waiting first", access: "write", notes: "Applications hold personal data, so the demo admin is refused." },
  "GET /api/v1/admin/worker-applications/{id}": { tag: "Worker verification", summary: "One application with the form answers and signed links to its documents (valid 5 minutes, for this admin only)", access: "write", errors: { 404: ["NOT_FOUND"] } },
  "POST /api/v1/admin/worker-applications/{id}/decide": { tag: "Worker verification", summary: "Approve or reject an application", access: "write", stepUp: "always", body: z.object({ decision: z.enum(["approved", "rejected"]), reason: z.string().optional().describe("Required (5 characters or more) for a rejection.") }), errors: { 400: ["INVALID_DECISION", "REASON_REQUIRED"], 404: ["NOT_FOUND"], 409: ["ALREADY_DECIDED"] }, audit: ["worker_application.approved", "worker_application.rejected"], response: ok },
  "GET /api/v1/admin/worker-documents/{fileId}": { tag: "Worker verification", summary: "Stream one ID document or selfie", access: "write", query: { exp: "Expiry of the signed link.", sig: "Signature of the link. It is made for one admin and one file; use the link from the application as it is." }, errors: { 403: ["LINK_EXPIRED"], 404: ["NOT_FOUND"] }, audit: ["worker_document.view"], contentType: "application/octet-stream", notes: "The content type is the stored file's (an image). `Cache-Control: private, no-store`. Every view is audited." },
};
